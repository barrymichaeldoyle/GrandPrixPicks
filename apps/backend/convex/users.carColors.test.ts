/// <reference types="vite/client" />

import { convexTest } from 'convex-test';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { api, internal } from './_generated/api';
import type { Id } from './_generated/dataModel';
import schema from './schema';

const modules = import.meta.glob('./**/*.ts');

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(Date.UTC(2027, 2, 10, 12));
});
afterEach(() => {
  vi.useRealTimers();
});

function makeTest() {
  return convexTest(schema, modules);
}
type Test = ReturnType<typeof makeTest>;

const TEAL_PINK = { helmetColor: 'teal', carColor: 'pink' } as const;

async function signUp(t: Test, subject: string) {
  const player = t.withIdentity({ subject });
  await player.mutation(api.users.syncProfile, {});
  await player.mutation(api.users.updateProfile, { username: subject });
  const me = await player.query(api.users.me, {});
  return { player, userId: me!._id };
}

async function seedStanding(t: Test, userId: Id<'users'>) {
  await t.run(async (ctx) => {
    const user = await ctx.db.get(userId);
    await ctx.db.insert('seasonStandings', {
      userId,
      season: 2027,
      totalPoints: 10,
      raceCount: 1,
      username: user?.username,
      displayName: user?.displayName,
      updatedAt: 0,
    });
  });
}

async function finishSync(t: Test) {
  await t.finishAllScheduledFunctions(vi.runAllTimers);
}

describe('setMyCarColors', () => {
  it('saves the colours and shows them on me and the public profile', async () => {
    const t = makeTest();
    const { player } = await signUp(t, 'lando');
    const before = await player.query(api.users.me, {});
    expect(before?.helmetColor).toBeUndefined();

    await player.mutation(api.users.setMyCarColors, TEAL_PINK);
    await finishSync(t);

    expect(await player.query(api.users.me, {})).toMatchObject(TEAL_PINK);
    expect(
      await t.query(api.users.getProfileByUsername, {
        username: before!.username!,
      }),
    ).toMatchObject(TEAL_PINK);
  });

  it('refuses a colour that is not in the palette', async () => {
    const t = makeTest();
    const { player } = await signUp(t, 'lando');
    await expect(
      player.mutation(api.users.setMyCarColors, {
        helmetColor: 'mauve' as never,
        carColor: 'pink',
      }),
    ).rejects.toThrow();
    expect((await player.query(api.users.me, {}))?.helmetColor).toBeUndefined();
  });

  it('refuses a signed-out caller', async () => {
    const t = makeTest();
    await expect(
      t.mutation(api.users.setMyCarColors, TEAL_PINK),
    ).rejects.toThrow();
  });

  it('paints a family player for their account holder only', async () => {
    const t = makeTest();
    const { player: parent } = await signUp(t, 'parent');
    const { player: stranger, userId: strangerId } = await signUp(
      t,
      'stranger',
    );
    const playerId = await parent.mutation(api.familyPlayers.addFamilyPlayer, {
      nickname: 'Sam',
    });

    await expect(
      stranger.mutation(api.users.setMyCarColors, { ...TEAL_PINK, playerId }),
    ).rejects.toThrow('Player not found');
    await expect(
      parent.mutation(api.users.setMyCarColors, {
        ...TEAL_PINK,
        playerId: strangerId,
      }),
    ).rejects.toThrow('Player not found');

    await parent.mutation(api.users.setMyCarColors, { ...TEAL_PINK, playerId });
    await finishSync(t);
    expect(
      await parent.query(api.familyPlayers.myFamilyPlayers, {}),
    ).toMatchObject([{ _id: playerId, ...TEAL_PINK }]);
    expect((await parent.query(api.users.me, {}))?.helmetColor).toBeUndefined();
  });
});

describe('player colours on lists', () => {
  it('reach the season leaderboard rows written before the change', async () => {
    const t = makeTest();
    const { player, userId } = await signUp(t, 'lando');
    const { userId: otherId } = await signUp(t, 'oscar');
    await seedStanding(t, userId);
    await seedStanding(t, otherId);

    await player.mutation(api.users.setMyCarColors, TEAL_PINK);
    await finishSync(t);

    const { entries } = await t.query(api.leaderboards.getSeasonLeaderboard, {
      season: 2027,
    });
    expect(entries.find((row) => row.userId === userId)).toMatchObject(
      TEAL_PINK,
    );
    expect(
      entries.find((row) => row.userId === otherId)?.helmetColor,
    ).toBeUndefined();
  });

  it('ends on the current colours when syncs run out of order', async () => {
    const t = makeTest();
    const { player, userId } = await signUp(t, 'lando');
    await seedStanding(t, userId);
    await player.mutation(api.users.setMyCarColors, TEAL_PINK);
    await finishSync(t);

    await t.mutation(internal.users.syncUserToStandingsBatch, {
      userId,
      fields: { helmetColor: 'red', carColor: 'blue' },
      step: 'season_standings',
      cursor: null,
    });
    await finishSync(t);

    const { entries } = await t.query(api.leaderboards.getSeasonLeaderboard, {
      season: 2027,
    });
    expect(entries[0]).toMatchObject(TEAL_PINK);
  });

  it('come back with league members, family players included', async () => {
    const t = makeTest();
    const { player: parent, userId } = await signUp(t, 'parent');
    const playerId = await parent.mutation(api.familyPlayers.addFamilyPlayer, {
      nickname: 'Sam',
    });
    await parent.mutation(api.leagues.createLeague, {
      name: 'The Doyles',
      slug: 'the-doyles',
      visibility: 'private',
    });
    const league = await t.run(async (ctx) =>
      ctx.db
        .query('leagues')
        .withIndex('by_slug', (q) => q.eq('slug', 'the-doyles'))
        .unique(),
    );
    const leagueId = league!._id;
    await parent.mutation(api.familyPlayers.addFamilyPlayerToLeague, {
      playerId,
      leagueId,
    });
    await parent.mutation(api.users.setMyCarColors, TEAL_PINK);
    await parent.mutation(api.users.setMyCarColors, {
      helmetColor: 'black',
      carColor: 'gold',
      playerId,
    });
    await finishSync(t);

    const members = await parent.query(api.leagues.getLeagueMembers, {
      leagueId,
    });
    expect(members.find((m) => m.userId === userId)).toMatchObject(TEAL_PINK);
    expect(members.find((m) => m.userId === playerId)).toMatchObject({
      helmetColor: 'black',
      carColor: 'gold',
    });
  });

  it('are read live on feed cards and new-follower notifications', async () => {
    const t = makeTest();
    const { player, userId } = await signUp(t, 'lando');
    const { player: fan, userId: fanId } = await signUp(t, 'fan');
    const feedEventId = await t.run(async (ctx) =>
      ctx.db.insert('feedEvents', {
        type: 'joined_league',
        userId,
        createdAt: 0,
      }),
    );
    await fan.mutation(api.follows.follow, { followeeId: userId });
    await player.mutation(api.users.setMyCarColors, TEAL_PINK);
    await fan.mutation(api.users.setMyCarColors, {
      helmetColor: 'red',
      carColor: 'blue',
    });
    await finishSync(t);

    const detail = await player.query(api.feed.getFeedEvent, { feedEventId });
    expect(detail?.event).toMatchObject(TEAL_PINK);

    const { page } = await player.query(
      api.inAppNotifications.getMyNotifications,
      { paginationOpts: { numItems: 10, cursor: null } },
    );
    expect(page).toMatchObject([
      { actorUserId: fanId, actorHelmetColor: 'red', actorCarColor: 'blue' },
    ]);
  });
});
