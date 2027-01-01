/// <reference types="vite/client" />
import { pairingsForRound } from '@grandprixpicks/shared/teams';
import { convexTest, type TestConvex } from 'convex-test';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { api, internal } from './_generated/api';
import type { Id } from './_generated/dataModel';
import {
  insertMatchups,
  insertPlayer,
  insertRace,
  insertRoster,
} from './lib/testing/seasonPicksFixture';
import schema from './schema';

const modules = import.meta.glob('./**/*.{ts,tsx}');

const SEASON = 2027;
const LAST_SEASON = 2026;
// Weekends open once season picks lock at testing, so the weekend tests run
// in March. Season picks are saved in January (`SEASON_PICKS_WINDOW`).
const NOW = Date.UTC(2027, 2, 10, 12);
const SEASON_PICKS_WINDOW = Date.UTC(2027, 0, 10, 12);
const DAY = 86_400_000;

type Drivers = Record<string, Id<'drivers'>>;

async function setup(players: string[] = ['player']) {
  const t = convexTest(schema, modules);
  const ids = await t.run(async (ctx) => {
    const users: Record<string, Id<'users'>> = {};
    for (const name of players) {
      users[name] = await insertPlayer(ctx, name);
    }
    return { d: await insertRoster(ctx, SEASON, ['TSU', 'OCO', 'HIR']), users };
  });
  return { t, as: (name: string) => t.withIdentity({ subject: name }), ...ids };
}

function topFive(d: Drivers) {
  return [d.VER, d.NOR, d.LEC, d.RUS, d.PIA];
}

async function rows(
  t: TestConvex<typeof schema>,
  userId: Id<'users'>,
  raceId: Id<'races'>,
) {
  return await t.run(async (ctx) => ({
    top5: await ctx.db
      .query('predictions')
      .withIndex('by_user_race_session', (q) =>
        q.eq('userId', userId).eq('raceId', raceId),
      )
      .collect(),
    h2h: await ctx.db
      .query('h2hPredictions')
      .withIndex('by_user_race_session', (q) =>
        q.eq('userId', userId).eq('raceId', raceId),
      )
      .collect(),
  }));
}

/** A 2027 weekend whose qualifying has just locked and whose race is open. */
async function lockedQualiRace(
  t: TestConvex<typeof schema>,
  round: number,
  season = SEASON,
) {
  return await t.run(async (ctx) =>
    insertRace(ctx, {
      season,
      round,
      slug: `round-${round}-${season}`,
      status: 'upcoming',
      qualiLockAt: NOW - 60_000,
      predictionLockAt: NOW + DAY,
    }),
  );
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
});
afterEach(() => {
  vi.useRealTimers();
});

describe('how default picks are made', () => {
  it('starts as a copy of season picks and mirrors them until edited directly', async () => {
    vi.setSystemTime(SEASON_PICKS_WINDOW);
    const { as, d } = await setup();
    const player = as('player');
    await player.mutation(api.seasonPicks.saveMySeasonPicks, {
      topFive: topFive(d),
      teammatePicks: [{ team: 'McLaren', driverId: d.PIA }],
    });
    expect(
      (await player.query(api.defaultPicks.getMyDefaultPicks, {}))
        ?.defaultPicks,
    ).toMatchObject({
      source: 'season_picks',
      topFive: topFive(d),
      duels: [{ team: 'McLaren', driverId: d.PIA, teammateId: d.NOR }],
    });

    // Editing season picks before the lock moves the default with them.
    await player.mutation(api.seasonPicks.saveMySeasonPicks, {
      topFive: [d.NOR, d.VER, d.LEC, d.RUS, d.PIA],
      teammatePicks: [],
    });
    expect(
      (await player.query(api.defaultPicks.getMyDefaultPicks, {}))?.defaultPicks
        ?.topFive,
    ).toEqual([d.NOR, d.VER, d.LEC, d.RUS, d.PIA]);

    // A direct edit makes it the player's own; season picks stop moving it,
    // and it never moves the season picks.
    await player.mutation(api.defaultPicks.updateMyDefaultPicks, {
      topFive: [d.HAM, d.VER, d.LEC, d.RUS, d.PIA],
      duels: [{ team: 'Ferrari', driverId: d.HAM }],
    });
    await player.mutation(api.seasonPicks.saveMySeasonPicks, {
      topFive: topFive(d),
      teammatePicks: [],
    });
    const defaults = await player.query(api.defaultPicks.getMyDefaultPicks, {});
    expect(defaults?.defaultPicks).toMatchObject({
      source: 'manual',
      topFive: [d.HAM, d.VER, d.LEC, d.RUS, d.PIA],
      duels: [{ team: 'Ferrari', driverId: d.HAM, teammateId: d.LEC }],
    });
    expect(
      (await player.query(api.seasonPicks.getMySeasonPicks, {}))?.picks
        ?.topFive,
    ).toEqual(topFive(d));
  });

  it('refuses an edit off the grid or for a season default picks do not run in', async () => {
    const { as, d } = await setup();
    const player = as('player');
    await expect(
      player.mutation(api.defaultPicks.updateMyDefaultPicks, {
        topFive: [d.VER, d.NOR, d.LEC, d.RUS, d.TSU],
        duels: [],
      }),
    ).rejects.toThrow(/grid/);
    await expect(
      player.mutation(api.defaultPicks.updateMyDefaultPicks, {
        season: LAST_SEASON,
        topFive: topFive(d),
        duels: [],
      }),
    ).rejects.toThrow(/do not run/);
  });

  it('takes the first weekend Top 5 and duels saved, and no later weekend', async () => {
    const { t, as, d, users } = await setup();
    const player = as('player');
    const round1 = await t.run(async (ctx) => {
      await insertMatchups(ctx, SEASON, d, pairingsForRound(1, SEASON));
      return insertRace(ctx, {
        season: SEASON,
        round: 1,
        slug: 'australia-2027',
        status: 'upcoming',
        qualiLockAt: NOW + DAY,
        predictionLockAt: NOW + 2 * DAY,
      });
    });
    const matchups = await t.query(api.h2h.getMatchupsForSeason, {
      season: SEASON,
      round: 1,
    });
    function team(name: string) {
      return matchups.find((m) => m.team === name)!;
    }

    await player.mutation(api.predictions.submitPrediction, {
      raceId: round1,
      picks: topFive(d),
    });
    await player.mutation(api.h2h.submitH2HPredictions, {
      raceId: round1,
      picks: [
        { matchupId: team('McLaren')._id, predictedWinnerId: d.PIA },
        { matchupId: team('Ferrari')._id, predictedWinnerId: d.HAM },
      ],
    });
    const first = await player.query(api.defaultPicks.getMyDefaultPicks, {});
    expect(first?.defaultPicks).toMatchObject({
      source: 'first_weekend',
      topFive: topFive(d),
      duels: [
        { team: 'McLaren', driverId: d.PIA, teammateId: d.NOR },
        { team: 'Ferrari', driverId: d.HAM, teammateId: d.LEC },
      ],
    });

    // Round 2: a wet-race punt must not become the default.
    const round2 = await t.run(async (ctx) => {
      await ctx.db.patch(round1, {
        status: 'finished',
        qualiLockAt: NOW - 2 * DAY,
        predictionLockAt: NOW - DAY,
        raceStartAt: NOW - DAY,
      });
      return insertRace(ctx, {
        season: SEASON,
        round: 2,
        slug: 'china-2027',
        status: 'upcoming',
        qualiLockAt: NOW + DAY,
        predictionLockAt: NOW + 2 * DAY,
      });
    });
    await player.mutation(api.predictions.submitPrediction, {
      raceId: round2,
      picks: [d.ALB, d.SAI, d.HUL, d.BOR, d.GAS],
    });
    await player.mutation(api.h2h.submitH2HPredictions, {
      raceId: round2,
      picks: [{ matchupId: team('McLaren')._id, predictedWinnerId: d.NOR }],
    });
    const later = await player.query(api.defaultPicks.getMyDefaultPicks, {});
    expect(later?.defaultPicks).toMatchObject({
      topFive: topFive(d),
      duels: first?.defaultPicks?.duels,
    });
    // Saving writes the player's own picks only: no default rows appear.
    expect(
      (await rows(t, users.player, round2)).top5.every((r) => !r.source),
    ).toBe(true);
  });

  it('takes both halves from the first weekend picked in full', async () => {
    const { t, as, d } = await setup();
    const player = as('player');
    const matchups = await t.run(async (ctx) =>
      insertMatchups(ctx, SEASON, d, pairingsForRound(1, SEASON)),
    );
    const round1 = await t.run(async (ctx) =>
      insertRace(ctx, {
        season: SEASON,
        round: 1,
        slug: 'round-1',
        status: 'upcoming',
        qualiLockAt: NOW + DAY,
        predictionLockAt: NOW + 2 * DAY,
      }),
    );
    await player.mutation(api.predictions.submitPrediction, {
      raceId: round1,
      picks: topFive(d),
    });
    // A Top 5 alone stands in until there is a full card.
    expect(
      (await player.query(api.defaultPicks.getMyDefaultPicks, {}))
        ?.defaultPicks,
    ).toMatchObject({ topFive: topFive(d), duels: [] });

    const round2 = await t.run(async (ctx) => {
      await ctx.db.patch(round1, {
        status: 'finished',
        qualiLockAt: NOW - 2 * DAY,
        predictionLockAt: NOW - DAY,
        raceStartAt: NOW - DAY,
      });
      return insertRace(ctx, {
        season: SEASON,
        round: 2,
        slug: 'round-2',
        status: 'upcoming',
        qualiLockAt: NOW + DAY,
        predictionLockAt: NOW + 2 * DAY,
      });
    });
    const second = [d.PIA, d.NOR, d.HAM, d.RUS, d.VER];
    await player.mutation(api.predictions.submitPrediction, {
      raceId: round2,
      picks: second,
    });
    await player.mutation(api.h2h.submitH2HPredictions, {
      raceId: round2,
      picks: [{ matchupId: matchups['McLaren:1'], predictedWinnerId: d.PIA }],
    });
    expect(
      (await player.query(api.defaultPicks.getMyDefaultPicks, {}))
        ?.defaultPicks,
    ).toMatchObject({
      source: 'first_weekend',
      topFive: second,
      duels: [{ team: 'McLaren', driverId: d.PIA, teammateId: d.NOR }],
    });
  });

  it('uses a random draw until the player picks for themselves', async () => {
    const { t, as, d } = await setup();
    const player = as('player');
    const { raceId, matchups } = await t.run(async (ctx) => {
      for (const pairing of pairingsForRound(1, SEASON)) {
        for (const code of [pairing.driver1Code, pairing.driver2Code]) {
          await ctx.db.insert('driverTeamStints', {
            season: SEASON,
            driverId: d[code],
            team: pairing.team,
            fromRound: 1,
            createdAt: 0,
            updatedAt: 0,
          });
        }
      }
      return {
        matchups: await insertMatchups(
          ctx,
          SEASON,
          d,
          pairingsForRound(1, SEASON),
        ),
        raceId: await insertRace(ctx, {
          season: SEASON,
          round: 1,
          slug: 'round-1',
          status: 'upcoming',
          qualiLockAt: NOW + DAY,
          predictionLockAt: NOW + 2 * DAY,
        }),
      };
    });
    async function defaults() {
      return (await player.query(api.defaultPicks.getMyDefaultPicks, {}))
        ?.defaultPicks;
    }

    await player.mutation(api.predictions.randomizePredictions, { raceId });
    await player.mutation(api.h2h.submitH2HPredictions, {
      raceId,
      picks: [{ matchupId: matchups['McLaren:1'], predictedWinnerId: d.PIA }],
      random: true,
    });
    const random = await defaults();
    expect(random).toMatchObject({
      source: 'random',
      duels: [{ team: 'McLaren', driverId: d.PIA }],
    });
    expect(random?.topFive).toHaveLength(5);

    // Every draw is from the round's grid, never a driver without a seat.
    const offGrid = new Set([d.TSU, d.OCO, d.HIR]);
    for (let i = 0; i < 15; i++) {
      await player.mutation(api.predictions.randomizePredictions, { raceId });
      const weekend = await player.query(api.predictions.myWeekendPredictions, {
        raceId,
      });
      expect(
        Object.values(weekend?.predictions ?? {})
          .flatMap((picks) => picks ?? [])
          .filter((id) => offGrid.has(id)),
      ).toEqual([]);
    }

    await player.mutation(api.predictions.submitPrediction, {
      raceId,
      picks: topFive(d),
    });
    // Random duels do not complete a default the player started themselves.
    await player.mutation(api.h2h.submitH2HPredictions, {
      raceId,
      picks: [{ matchupId: matchups['McLaren:1'], predictedWinnerId: d.PIA }],
      random: true,
    });
    expect(await defaults()).toMatchObject({
      source: 'first_weekend',
      topFive: topFive(d),
      duels: [],
    });
    await player.mutation(api.h2h.submitH2HPredictions, {
      raceId,
      picks: [{ matchupId: matchups['McLaren:1'], predictedWinnerId: d.NOR }],
    });
    expect(await defaults()).toMatchObject({
      source: 'first_weekend',
      duels: [{ team: 'McLaren', driverId: d.NOR }],
    });
  });
});

describe('applying default picks at a lock', () => {
  it('writes the default for a player with no pick, leaves an own pick alone, and is idempotent', async () => {
    const { t, as, d, users } = await setup(['player', 'picker']);
    for (const name of ['player', 'picker']) {
      await as(name).mutation(api.defaultPicks.updateMyDefaultPicks, {
        topFive: topFive(d),
        duels: [{ team: 'McLaren', driverId: d.PIA }],
      });
    }
    const raceId = await lockedQualiRace(t, 2);
    const matchups = await t.run(async (ctx) =>
      insertMatchups(ctx, SEASON, d, pairingsForRound(1, SEASON)),
    );
    await t.run(async (ctx) => {
      await ctx.db.insert('predictions', {
        userId: users.picker,
        raceId,
        sessionType: 'quali',
        picks: [d.ALO, d.STR, d.GAS, d.COL, d.ALB],
        submittedAt: 0,
        updatedAt: 0,
      });
      await ctx.db.insert('h2hPredictions', {
        userId: users.picker,
        raceId,
        sessionType: 'quali',
        matchupId: matchups['McLaren:1'],
        predictedWinnerId: d.NOR,
        submittedAt: 0,
        updatedAt: 0,
      });
    });

    const args = { raceId, sessionType: 'quali' as const };
    const first = await t.mutation(
      internal.defaultPicks.applyDefaultPicksForSession,
      args,
    );
    expect(first).toMatchObject({
      status: 'applied',
      top5Written: 1,
      // McLaren from the default duel, three more teams its Top 5 answers;
      // for the picker, the three teams their own Top 5 answers and the three
      // it leaves to the default.
      h2hWritten: 10,
    });

    const player = await rows(t, users.player, raceId);
    expect(player.top5).toHaveLength(1);
    expect(player.top5[0]).toMatchObject({
      sessionType: 'quali',
      picks: topFive(d),
      source: 'default',
    });
    // The default duel goes against the default Top 5 at McLaren, and wins.
    expect(
      Object.fromEntries(player.h2h.map((r) => [r.matchupId, r])),
    ).toMatchObject({
      [matchups['McLaren:1']]: {
        predictedWinnerId: d.PIA,
        source: 'default',
      },
      [matchups['Ferrari:1']]: {
        predictedWinnerId: d.LEC,
        source: 'default',
      },
    });
    const picker = await rows(t, users.picker, raceId);
    expect(picker.top5.map((r) => [r.picks[0], r.source])).toEqual([
      [d.ALO, undefined],
    ]);
    expect(
      picker.h2h
        .filter((r) => r.matchupId === matchups['McLaren:1'])
        .map((r) => [r.predictedWinnerId, r.source]),
    ).toEqual([[d.NOR, undefined]]);

    const again = await t.mutation(
      internal.defaultPicks.applyDefaultPicksForSession,
      args,
    );
    expect(again).toMatchObject({ top5Written: 0, h2hWritten: 0 });
    expect((await rows(t, users.player, raceId)).top5).toHaveLength(1);

    // The race session has not locked: nothing is written before a lock.
    expect(
      await t.mutation(internal.defaultPicks.applyDefaultPicksForSession, {
        raceId,
        sessionType: 'race',
      }),
    ).toMatchObject({ status: 'not_locked', top5Written: 0 });

    // The marker reaches the picks payloads.
    const marked = await as('player').query(
      api.defaultPicks.getMyDefaultAppliedForRace,
      { raceId },
    );
    expect(marked).toEqual({ top5: ['quali'], h2h: ['quali'] });
    const weekend = await as('player').query(
      api.predictions.myWeekendPredictions,
      { raceId },
    );
    expect(weekend?.defaultSessions).toEqual(['quali']);
  });

  it('fills the duels left open from the player’s own Top 5, then their defaults', async () => {
    const { t, as, d, users } = await setup();
    await as('player').mutation(api.defaultPicks.updateMyDefaultPicks, {
      topFive: topFive(d),
      duels: [
        { team: 'McLaren', driverId: d.NOR },
        { team: 'Ferrari', driverId: d.LEC },
        { team: 'Williams', driverId: d.SAI },
      ],
    });
    const raceId = await lockedQualiRace(t, 2);
    const matchups = await t.run(async (ctx) => {
      const ids = await insertMatchups(
        ctx,
        SEASON,
        d,
        pairingsForRound(1, SEASON),
      );
      await ctx.db.insert('predictions', {
        userId: users.player,
        raceId,
        sessionType: 'quali',
        picks: [d.PIA, d.NOR, d.HAM, d.ALO, d.GAS],
        submittedAt: 0,
        updatedAt: 0,
      });
      // One duel of their own, against their own Top 5.
      await ctx.db.insert('h2hPredictions', {
        userId: users.player,
        raceId,
        sessionType: 'quali',
        matchupId: ids['Ferrari:1'],
        predictedWinnerId: d.LEC,
        submittedAt: 0,
        updatedAt: 0,
      });
      return ids;
    });

    await t.mutation(internal.defaultPicks.applyDefaultPicksForSession, {
      raceId,
      sessionType: 'quali',
    });

    const written = await rows(t, users.player, raceId);
    expect(written.top5).toHaveLength(1);
    expect(written.top5[0].source).toBeUndefined();
    const byMatchup = Object.fromEntries(
      written.h2h.map((r) => [r.matchupId, [r.predictedWinnerId, r.source]]),
    );
    expect(byMatchup).toMatchObject({
      // Saved by the player: untouched.
      [matchups['Ferrari:1']]: [d.LEC, undefined],
      // Their Top 5 has Piastri ahead, over the default's Norris.
      [matchups['McLaren:1']]: [d.PIA, 'default'],
      // Their Top 5 says nothing: the default duel.
      [matchups['Williams:1']]: [d.SAI, 'default'],
    });
    // A set the player started is still theirs, not "default picks".
    expect(
      await as('player').query(api.defaultPicks.getMyDefaultAppliedForRace, {
        raceId,
      }),
    ).toEqual({ top5: [], h2h: [] });
    // Nobody called Haas, so it stays open.
    expect(byMatchup[matchups['Haas:1']]).toBeUndefined();
  });

  it('follows a seat that changed hands, leaves a fully changed duel unpicked, and keeps a Top 5 driver who is off the grid', async () => {
    const { t, as, d, users } = await setup();
    await as('player').mutation(api.defaultPicks.updateMyDefaultPicks, {
      topFive: [d.VER, d.NOR, d.LAW, d.LEC, d.PIA],
      duels: [
        { team: 'McLaren', driverId: d.NOR },
        { team: 'Racing Bulls', driverId: d.LAW },
        { team: 'Haas', driverId: d.BEA },
      ],
    });
    const raceId = await lockedQualiRace(t, 2);
    // From round 2: Tsunoda replaces Lawson at Racing Bulls; Haas changes
    // both seats; Lawson is out of a car.
    const matchups = await t.run(async (ctx) =>
      insertMatchups(ctx, SEASON, d, [
        {
          team: 'McLaren',
          driver1Code: 'NOR',
          driver2Code: 'PIA',
          fromRound: 1,
        },
        {
          team: 'Racing Bulls',
          driver1Code: 'LAW',
          driver2Code: 'LIN',
          fromRound: 1,
          toRound: 1,
        },
        {
          team: 'Racing Bulls',
          driver1Code: 'TSU',
          driver2Code: 'LIN',
          fromRound: 2,
        },
        {
          team: 'Haas',
          driver1Code: 'CAM',
          driver2Code: 'BEA',
          fromRound: 1,
          toRound: 1,
        },
        { team: 'Haas', driver1Code: 'OCO', driver2Code: 'HIR', fromRound: 2 },
      ]),
    );

    await t.mutation(internal.defaultPicks.applyDefaultPicksForSession, {
      raceId,
      sessionType: 'quali',
    });

    const written = await rows(t, users.player, raceId);
    expect(written.top5[0].picks).toEqual([d.VER, d.NOR, d.LAW, d.LEC, d.PIA]);
    const byMatchup = Object.fromEntries(
      written.h2h.map((r) => [r.matchupId, r.predictedWinnerId]),
    );
    expect(byMatchup).toEqual({
      [matchups['McLaren:1']]: d.NOR,
      [matchups['Racing Bulls:2']]: d.TSU,
    });
  });
});

describe('default picks stay out of what counts players who picked', () => {
  it('keeps defaults out of consensus, session_locked feed events and lock bells', async () => {
    const pickers = ['p1', 'p2', 'p3', 'p4', 'p5'];
    const { t, as, d, users } = await setup([...pickers, 'absent']);
    await as('absent').mutation(api.defaultPicks.updateMyDefaultPicks, {
      topFive: [d.ALO, d.STR, d.GAS, d.COL, d.ALB],
      duels: [],
    });
    const raceId = await lockedQualiRace(t, 2);
    await t.run(async (ctx) => {
      for (const name of pickers) {
        await ctx.db.insert('predictions', {
          userId: users[name],
          raceId,
          sessionType: 'quali',
          picks: topFive(d),
          submittedAt: 0,
          updatedAt: 0,
        });
      }
    });

    // The lock job: bells, then default picks and feed events, scheduled.
    await t.mutation(internal.inAppNotifications.notifyUsersSessionLocked, {
      raceId,
      sessionType: 'quali',
    });
    await t.finishAllScheduledFunctions(vi.runAllTimers);

    const absent = await rows(t, users.absent, raceId);
    expect(absent.top5).toEqual([
      expect.objectContaining({ source: 'default' }),
    ]);

    const { feed, bells } = await t.run(async (ctx) => ({
      feed: await ctx.db
        .query('feedEvents')
        .withIndex('by_race_session', (q) =>
          q.eq('raceId', raceId).eq('sessionType', 'quali'),
        )
        .collect(),
      bells: await ctx.db.query('inAppNotifications').collect(),
    }));
    expect(feed.filter((e) => e.type === 'session_locked')).toHaveLength(5);
    expect(feed.some((e) => e.userId === users.absent)).toBe(false);
    expect(bells.some((b) => b.userId === users.absent)).toBe(false);

    const consensus = await t.query(api.consensus.getSessionConsensus, {
      raceId,
      sessionType: 'quali',
    });
    expect(consensus?.entrants).toBe(5);
    expect(consensus?.drivers.some((row) => row.driverId === d.ALO)).toBe(
      false,
    );
  });
});

describe('2026 is untouched', () => {
  it('creates no default from a 2026 pick and applies none at a 2026 lock', async () => {
    const { t, as, d, users } = await setup(['player', 'absent']);
    const raceId = await lockedQualiRace(t, 23, LAST_SEASON);
    const matchupId = await t.run(async (ctx) => {
      // A 2026 default could only exist by hand; it must still not apply.
      await ctx.db.insert('defaultPicks', {
        userId: users.absent,
        season: LAST_SEASON,
        topFive: topFive(d),
        duels: [],
        source: 'manual',
        createdAt: 0,
        updatedAt: 0,
      });
      return ctx.db.insert('h2hMatchups', {
        season: LAST_SEASON,
        team: 'McLaren',
        driver1Id: d.NOR,
        driver2Id: d.PIA,
        fromRound: 1,
        createdAt: 0,
        updatedAt: 0,
      });
    });

    await as('player').mutation(api.predictions.submitPrediction, {
      raceId,
      picks: topFive(d),
      sessionType: 'race',
    });
    await as('player').mutation(api.h2h.submitH2HPredictions, {
      raceId,
      picks: [{ matchupId, predictedWinnerId: d.NOR }],
      sessionType: 'race',
    });

    await t.mutation(internal.inAppNotifications.notifyUsersSessionLocked, {
      raceId,
      sessionType: 'quali',
    });
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    expect(
      await t.mutation(internal.defaultPicks.applyDefaultPicksForSession, {
        raceId,
        sessionType: 'quali',
      }),
    ).toMatchObject({ status: 'not_applicable', top5Written: 0 });

    const state = await t.run(async (ctx) => ({
      defaults: await ctx.db.query('defaultPicks').collect(),
      defaultRows: [
        ...(await ctx.db.query('predictions').collect()),
        ...(await ctx.db.query('h2hPredictions').collect()),
      ].filter((row) => row.source === 'default'),
    }));
    expect(state.defaults.map((row) => row.userId)).toEqual([users.absent]);
    expect(state.defaultRows).toEqual([]);
    expect((await rows(t, users.absent, raceId)).top5).toEqual([]);
  });
});
