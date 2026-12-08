/// <reference types="vite/client" />

import { convexTest } from 'convex-test';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { internal } from './_generated/api';
import type { Id } from './_generated/dataModel';
import schema from './schema';

const modules = import.meta.glob('./**/*.ts');

const NOW = Date.UTC(2027, 2, 14, 18);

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

/**
 * One player with two scored weekends in 2026 and one in 2027, and a second
 * player who only played 2026. Rows are written straight into `scores` and
 * `h2hScores`, which carry no season of their own.
 */
async function seedTwoSeasons(t: Test) {
  return await t.run(async (ctx) => {
    function race(season: number, round: number) {
      return ctx.db.insert('races', {
        season,
        round,
        name: `Round ${round} ${season}`,
        slug: `round-${round}-${season}`,
        raceStartAt: NOW,
        predictionLockAt: NOW,
        status: 'finished',
        createdAt: 0,
        updatedAt: 0,
      });
    }
    function user(name: string) {
      return ctx.db.insert('users', {
        clerkUserId: name,
        username: name,
        createdAt: 0,
        updatedAt: 0,
      });
    }

    const races = {
      a2026: await race(2026, 1),
      b2026: await race(2026, 2),
      a2027: await race(2027, 1),
    };
    const veteran = await user('veteran');
    const retired = await user('retired');

    async function top5(
      userId: Id<'users'>,
      raceId: Id<'races'>,
      sessionType: 'quali' | 'race',
      points: number,
    ) {
      await ctx.db.insert('scores', {
        userId,
        raceId,
        sessionType,
        points,
        createdAt: 0,
        updatedAt: 0,
      });
    }
    async function h2h(
      userId: Id<'users'>,
      raceId: Id<'races'>,
      sessionType: 'quali' | 'race',
      correctPicks: number,
    ) {
      await ctx.db.insert('h2hScores', {
        userId,
        raceId,
        sessionType,
        points: correctPicks,
        correctPicks,
        totalPicks: 11,
        createdAt: 0,
        updatedAt: 0,
      });
    }

    await top5(veteran, races.a2026, 'quali', 20);
    await top5(veteran, races.a2026, 'race', 25);
    await top5(veteran, races.b2026, 'race', 10);
    await top5(veteran, races.a2027, 'quali', 7);
    await top5(veteran, races.a2027, 'race', 3);
    await top5(retired, races.b2026, 'race', 15);

    await h2h(veteran, races.a2026, 'race', 9);
    await h2h(veteran, races.b2026, 'quali', 8);
    await h2h(veteran, races.a2027, 'race', 4);
    await h2h(retired, races.a2026, 'race', 6);

    return { races, veteran, retired };
  });
}

async function standings(t: Test, userId: Id<'users'>, season: number) {
  return await t.run(async (ctx) => {
    const top5 = await ctx.db
      .query('seasonStandings')
      .withIndex('by_user_season', (q) =>
        q.eq('userId', userId).eq('season', season),
      )
      .unique();
    const h2h = await ctx.db
      .query('h2hSeasonStandings')
      .withIndex('by_user_season', (q) =>
        q.eq('userId', userId).eq('season', season),
      )
      .unique();
    return {
      top5: top5 && {
        totalPoints: top5.totalPoints,
        raceCount: top5.raceCount,
      },
      h2h: h2h && {
        totalPoints: h2h.totalPoints,
        raceCount: h2h.raceCount,
        correctPicks: h2h.correctPicks,
        totalPicks: h2h.totalPicks,
      },
    };
  });
}

describe('season standings count only their own season', () => {
  it('sums Top 5 and H2H per season, with a per-season race count', async () => {
    const t = makeTest();
    const { veteran, retired } = await seedTwoSeasons(t);

    for (const season of [2026, 2027]) {
      const userIds = [veteran, retired];
      await t.mutation(internal.results.updateStandingsBatch, {
        userIds,
        season,
      });
      await t.mutation(internal.results.updateH2HStandingsBatch, {
        userIds,
        season,
      });
    }

    expect(await standings(t, veteran, 2026)).toEqual({
      top5: { totalPoints: 55, raceCount: 2 },
      h2h: { totalPoints: 17, raceCount: 2, correctPicks: 17, totalPicks: 22 },
    });
    // Before the fix this read 65 Top 5 points over 3 races: 2026 folded in.
    expect(await standings(t, veteran, 2027)).toEqual({
      top5: { totalPoints: 10, raceCount: 1 },
      h2h: { totalPoints: 4, raceCount: 1, correctPicks: 4, totalPicks: 11 },
    });
    // A player who sat out 2027 scores nothing in it, whatever 2026 held.
    expect(await standings(t, retired, 2027)).toEqual({
      top5: { totalPoints: 0, raceCount: 0 },
      h2h: { totalPoints: 0, raceCount: 0, correctPicks: 0, totalPicks: 0 },
    });
  });

  it('recomputes the rolled-back season only, from that season alone', async () => {
    const t = makeTest();
    const { races, veteran } = await seedTwoSeasons(t);

    await t.mutation(internal.results.emergencyRollbackResults, {
      raceId: races.a2027,
      sessionType: 'quali',
    });

    expect(await standings(t, veteran, 2027)).toEqual({
      top5: { totalPoints: 3, raceCount: 1 },
      h2h: { totalPoints: 4, raceCount: 1, correctPicks: 4, totalPicks: 11 },
    });
    // The rollback was a 2027 session, so 2026 was never written.
    expect(await standings(t, veteran, 2026)).toEqual({
      top5: null,
      h2h: null,
    });
  });

  it('scores a published 2027 session into a 2027 table holding no 2026 points', async () => {
    const t = makeTest();
    const { races, veteran } = await seedTwoSeasons(t);
    const driverIds = await t.run(async (ctx) => {
      const ids: Array<Id<'drivers'>> = [];
      for (const code of ['VER', 'NOR', 'LEC', 'HAM', 'PIA']) {
        ids.push(
          await ctx.db.insert('drivers', {
            code,
            displayName: code,
            team: 'Test',
            createdAt: 0,
            updatedAt: 0,
          }),
        );
      }
      await ctx.db.insert('predictions', {
        userId: veteran,
        raceId: races.a2027,
        sessionType: 'sprint',
        picks: ids,
        submittedAt: 0,
        updatedAt: 0,
      });
      return ids;
    });

    await t.mutation(internal.results.emergencyPublishResults, {
      raceId: races.a2027,
      sessionType: 'sprint',
      classification: driverIds,
      suppressNotifications: true,
    });
    await t.finishAllScheduledFunctions(vi.runAllTimers);

    // 10 already in 2027, plus a perfect 25 on the sprint. Never the 55 from
    // 2026.
    expect((await standings(t, veteran, 2027)).top5).toEqual({
      totalPoints: 35,
      raceCount: 1,
    });
  });

  it('backfills one season without the others', async () => {
    const t = makeTest();
    const { veteran, retired } = await seedTwoSeasons(t);

    const counts = await t.mutation(internal.seed.backfillStandings, {
      season: 2027,
    });

    expect(counts).toEqual({ top5Count: 1, h2hCount: 1 });
    expect(await standings(t, veteran, 2027)).toEqual({
      top5: { totalPoints: 10, raceCount: 1 },
      h2h: { totalPoints: 4, raceCount: 1, correctPicks: 4, totalPicks: 11 },
    });
    expect(await standings(t, retired, 2027)).toEqual({
      top5: null,
      h2h: null,
    });
  });
});
