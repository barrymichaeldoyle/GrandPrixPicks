/// <reference types="vite/client" />

import { convexTest } from 'convex-test';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { api, internal } from './_generated/api';
import type { Id } from './_generated/dataModel';
import schema from './schema';

const modules = import.meta.glob('./**/*.ts');

const NOW = Date.UTC(2027, 2, 10, 12);
const LOCK = NOW + 2 * 24 * 60 * 60 * 1000;

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
});
afterEach(() => {
  vi.useRealTimers();
});

function makeTest() {
  return convexTest(schema, modules);
}
type Test = ReturnType<typeof makeTest>;

async function seedWeekend(t: Test) {
  return await t.run(async (ctx) => {
    const raceId = await ctx.db.insert('races', {
      season: 2027,
      round: 1,
      name: 'Australian Grand Prix',
      slug: 'australia-2027',
      raceStartAt: LOCK,
      predictionLockAt: LOCK,
      qualiLockAt: LOCK - 24 * 60 * 60 * 1000,
      status: 'upcoming',
      createdAt: 0,
      updatedAt: 0,
    });
    const driverIds: Array<Id<'drivers'>> = [];
    for (const code of ['AAA', 'BBB', 'CCC', 'DDD', 'EEE', 'FFF']) {
      driverIds.push(
        await ctx.db.insert('drivers', {
          code,
          displayName: code,
          createdAt: 0,
          updatedAt: 0,
        }),
      );
    }
    return { raceId, driverIds };
  });
}

/** An account holder with one family player, both in a private league. */
async function seedFamily(t: Test) {
  const parent = t.withIdentity({ subject: 'parent' });
  await parent.mutation(api.users.syncProfile, {});
  const playerId = await parent.mutation(api.familyPlayers.addFamilyPlayer, {
    nickname: '  Sam  ',
  });
  const league = await parent.mutation(api.leagues.createLeague, {
    name: 'The Doyles',
    slug: 'the-doyles',
    visibility: 'private',
  });
  const leagueId = (await t.run(async (ctx) =>
    ctx.db
      .query('leagues')
      .withIndex('by_slug', (q) => q.eq('slug', 'the-doyles'))
      .unique(),
  ))!._id;
  await parent.mutation(api.familyPlayers.addFamilyPlayerToLeague, {
    playerId,
    leagueId,
  });
  return { parent, playerId, leagueId, league };
}

/** Score the race session for everyone who picked, as publishing does. */
async function scoreRace(
  t: Test,
  raceId: Id<'races'>,
  classification: Array<Id<'drivers'>>,
) {
  await t.run(async (ctx) => {
    await ctx.db.patch(raceId, { status: 'finished' });
  });
  const resultId = await t.run(async (ctx) =>
    ctx.db.insert('results', {
      raceId,
      sessionType: 'race',
      classification,
      publishedAt: NOW,
      updatedAt: NOW,
    } as never),
  );
  const predictionIds = await t.run(async (ctx) =>
    (
      await ctx.db
        .query('predictions')
        .withIndex('by_race_session', (q) =>
          q.eq('raceId', raceId).eq('sessionType', 'race'),
        )
        .collect()
    ).map((row) => row._id),
  );
  await t.mutation(internal.results.scoreTopFiveBatch, {
    predictionIds,
    classification,
    raceId,
    sessionType: 'race',
    season: 2027,
    resultId,
    suppressNotifications: true,
  });
  const userIds = await t.run(async (ctx) =>
    Promise.all(
      predictionIds.map(async (id) => (await ctx.db.get(id))!.userId),
    ),
  );
  await t.mutation(internal.results.updateStandingsBatch, {
    userIds,
    season: 2027,
  });
}

describe('family players', () => {
  it('are nickname-only rows owned by the account holder', async () => {
    const t = makeTest();
    const { parent, playerId } = await seedFamily(t);

    const players = await parent.query(api.familyPlayers.myFamilyPlayers, {});
    expect(players).toHaveLength(1);
    expect(players[0]).toMatchObject({ _id: playerId, nickname: 'Sam' });

    const row = await t.run(async (ctx) => ctx.db.get(playerId));
    expect(row?.username).toBeUndefined();
    expect(row?.email).toBeUndefined();
  });

  it('cannot be picked for, renamed or followed by anyone else', async () => {
    const t = makeTest();
    const { raceId, driverIds } = await seedWeekend(t);
    const { playerId } = await seedFamily(t);
    const stranger = t.withIdentity({ subject: 'stranger' });
    await stranger.mutation(api.users.syncProfile, {});

    await expect(
      stranger.mutation(api.predictions.submitPrediction, {
        raceId,
        picks: driverIds.slice(0, 5),
        playerId,
      }),
    ).rejects.toThrow('Player not found');
    await expect(
      stranger.mutation(api.familyPlayers.renameFamilyPlayer, {
        playerId,
        nickname: 'Hacked',
      }),
    ).rejects.toThrow('Player not found');
    await expect(
      stranger.mutation(api.follows.follow, { followeeId: playerId }),
    ).rejects.toThrow();
    expect(
      await stranger.query(api.predictions.myWeekendPredictions, {
        raceId,
        playerId,
      }),
    ).toBeNull();
  });

  it('keeps picks separate from the account holder’s', async () => {
    const t = makeTest();
    const { raceId, driverIds } = await seedWeekend(t);
    const { parent, playerId } = await seedFamily(t);

    await parent.mutation(api.predictions.submitPrediction, {
      raceId,
      picks: driverIds.slice(0, 5),
    });
    await parent.mutation(api.predictions.submitPrediction, {
      raceId,
      picks: driverIds.slice(1, 6),
      playerId,
    });

    const own = await parent.query(api.predictions.myWeekendPredictions, {
      raceId,
    });
    const sams = await parent.query(api.predictions.myWeekendPredictions, {
      raceId,
      playerId,
    });
    expect(own?.predictions.race).toEqual(driverIds.slice(0, 5));
    expect(sams?.predictions.race).toEqual(driverIds.slice(1, 6));
  });

  it('stay off public boards and appear on the league board', async () => {
    const t = makeTest();
    const { raceId, driverIds } = await seedWeekend(t);
    const { parent, playerId, leagueId } = await seedFamily(t);
    const parentId = (await parent.query(api.users.me, {}))!._id;

    await parent.mutation(api.predictions.submitPrediction, {
      raceId,
      picks: driverIds.slice(0, 5),
    });
    await parent.mutation(api.predictions.submitPrediction, {
      raceId,
      picks: driverIds.slice(0, 5),
      playerId,
    });
    await scoreRace(t, raceId, driverIds);

    const season = await t.query(api.leaderboards.getSeasonLeaderboard, {
      season: 2027,
    });
    expect(season.entries.map((e) => e.userId)).toEqual([parentId]);
    expect(season.totalCount).toBe(1);

    const weekend = await t.query(api.leaderboards.getCombinedRaceLeaderboard, {
      raceId,
    });
    expect(weekend.entries.map((e) => e.userId)).toEqual([parentId]);

    const raceBoard = await t.query(api.leaderboards.getRaceLeaderboard, {
      raceId,
    });
    expect(raceBoard.entries.map((e) => e.userId)).toEqual([parentId]);

    const league = await parent.query(api.leaderboards.getLeagueLeaderboard, {
      leagueId,
    });
    expect(league.entries.map((e) => e.userId).sort()).toEqual(
      [parentId, playerId].sort(),
    );
    const sam = league.entries.find((e) => e.userId === playerId);
    expect(sam?.displayName).toBe('Sam');

    const members = await parent.query(api.leagues.getLeagueMembers, {
      leagueId,
    });
    expect(members.find((m) => m.userId === playerId)).toMatchObject({
      familyPlayer: true,
      managedByViewer: true,
    });
  });

  it('get no feed events or bells', async () => {
    const t = makeTest();
    const { raceId, driverIds } = await seedWeekend(t);
    const { parent, playerId } = await seedFamily(t);
    await parent.mutation(api.predictions.submitPrediction, {
      raceId,
      picks: driverIds.slice(0, 5),
      playerId,
    });
    await scoreRace(t, raceId, driverIds);

    await t.mutation(internal.feed.writeFeedEventsForSession, {
      raceId,
      sessionType: 'race',
    });
    await t.mutation(internal.inAppNotifications.createResultsNotification, {
      userId: playerId,
      raceId,
      sessionType: 'race',
      raceName: 'Australian Grand Prix',
      raceSlug: 'australia-2027',
    });

    const { feed, bells } = await t.run(async (ctx) => ({
      feed: await ctx.db
        .query('feedEvents')
        .withIndex('by_user_created', (q) => q.eq('userId', playerId))
        .collect(),
      bells: await ctx.db
        .query('inAppNotifications')
        .withIndex('by_user_created', (q) => q.eq('userId', playerId))
        .collect(),
    }));
    expect(feed).toEqual([]);
    expect(bells).toEqual([]);
  });

  it('leave the league with the account holder', async () => {
    const t = makeTest();
    const { parent, playerId, leagueId } = await seedFamily(t);
    const friend = t.withIdentity({ subject: 'friend' });
    await friend.mutation(api.users.syncProfile, {});
    await friend.mutation(api.leagues.joinLeague, { leagueId });
    const friendId = (await friend.query(api.users.me, {}))!._id;
    await parent.mutation(api.leagues.promoteMember, {
      leagueId,
      userId: friendId,
    });
    await expect(
      parent.mutation(api.leagues.promoteMember, {
        leagueId,
        userId: playerId,
      }),
    ).rejects.toThrow();

    await parent.mutation(api.leagues.leaveLeague, { leagueId });

    const members = await t.run(async (ctx) =>
      ctx.db
        .query('leagueMembers')
        .withIndex('by_league', (q) => q.eq('leagueId', leagueId))
        .collect(),
    );
    expect(members.map((m) => m.userId)).toEqual([friendId]);
    const league = await t.run(async (ctx) => ctx.db.get(leagueId));
    expect(league?.memberCount).toBe(1);
  });

  it('are limited to six, with distinct nicknames', async () => {
    const t = makeTest();
    const parent = t.withIdentity({ subject: 'parent' });
    await parent.mutation(api.users.syncProfile, {});
    for (const nickname of ['A', 'B', 'C', 'D', 'E', 'F']) {
      await parent.mutation(api.familyPlayers.addFamilyPlayer, { nickname });
    }
    await expect(
      parent.mutation(api.familyPlayers.addFamilyPlayer, { nickname: 'G' }),
    ).rejects.toThrow('up to 6');
    await expect(
      parent.mutation(api.familyPlayers.renameFamilyPlayer, {
        playerId: (
          await parent.query(api.familyPlayers.myFamilyPlayers, {})
        )[0]!._id,
        nickname: 'b',
      }),
    ).rejects.toThrow('already have');
  });

  it('are removed with their picks', async () => {
    const t = makeTest();
    const { raceId, driverIds } = await seedWeekend(t);
    const { parent, playerId } = await seedFamily(t);
    await parent.mutation(api.predictions.submitPrediction, {
      raceId,
      picks: driverIds.slice(0, 5),
      playerId,
    });

    await parent.mutation(api.familyPlayers.removeFamilyPlayer, { playerId });
    await t.finishAllScheduledFunctions(vi.runAllTimers);

    const { user, picks, memberships } = await t.run(async (ctx) => ({
      user: await ctx.db.get(playerId),
      picks: await ctx.db
        .query('predictions')
        .withIndex('by_user', (q) => q.eq('userId', playerId))
        .collect(),
      memberships: await ctx.db
        .query('leagueMembers')
        .withIndex('by_user', (q) => q.eq('userId', playerId))
        .collect(),
    }));
    expect(user).toBeNull();
    expect(picks).toEqual([]);
    expect(memberships).toEqual([]);
    expect(await parent.query(api.familyPlayers.myFamilyPlayers, {})).toEqual(
      [],
    );
  });
});
