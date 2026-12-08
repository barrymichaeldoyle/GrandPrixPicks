/// <reference types="vite/client" />

import { convexTest } from 'convex-test';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { api } from './_generated/api';
import type { Id } from './_generated/dataModel';
import schema from './schema';

const modules = import.meta.glob('./**/*.ts');

// After 2027 testing starts, when 2027 weekends open (`weekendPicksOpenAt`).
const AFTER_TESTING = Date.UTC(2027, 1, 25, 12);

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

type Ctx = Parameters<Parameters<ReturnType<typeof convexTest>['run']>[0]>[0];

async function addUser(ctx: Ctx, username: string) {
  return await ctx.db.insert('users', {
    clerkUserId: username,
    username,
    displayName: username,
    createdAt: 0,
    updatedAt: 0,
  });
}

async function addRace(
  ctx: Ctx,
  args: {
    season: number;
    round: number;
    startAt: number;
    status: 'upcoming' | 'locked' | 'finished' | 'cancelled';
  },
) {
  return await ctx.db.insert('races', {
    season: args.season,
    round: args.round,
    name: `Round ${args.round} Grand Prix`,
    slug: `round-${args.round}-${args.season}`,
    raceStartAt: args.startAt,
    predictionLockAt: args.startAt,
    status: args.status,
    createdAt: 0,
    updatedAt: 0,
  });
}

async function addScore(
  ctx: Ctx,
  userId: Id<'users'>,
  raceId: Id<'races'>,
  points: number,
) {
  await ctx.db.insert('scores', {
    userId,
    raceId,
    sessionType: 'race',
    points,
    createdAt: 0,
    updatedAt: 0,
  });
}

async function addStanding(
  ctx: Ctx,
  userId: Id<'users'>,
  username: string,
  top5: number,
  h2h: number,
) {
  await ctx.db.insert('seasonStandings', {
    userId,
    season: 2026,
    totalPoints: top5,
    raceCount: 2,
    username,
    updatedAt: 0,
  });
  await ctx.db.insert('h2hSeasonStandings', {
    userId,
    season: 2026,
    totalPoints: h2h,
    raceCount: 2,
    correctPicks: h2h,
    totalPicks: 22,
    username,
    updatedAt: 0,
  });
}

/**
 * A two-round season: round 1 finished, the final round in `finalStatus`.
 * The viewer tops the Top 5 table, but "duels" wins the season board once
 * H2H points are added. The champion and the viewer's own rank and points all
 * come from that one board, so the card cannot name a champion beside a
 * viewer reading P1.
 */
async function seedSeason(
  t: ReturnType<typeof convexTest>,
  finalStatus: 'locked' | 'finished',
) {
  const now = Date.now();
  return await t.run(async (ctx) => {
    const viewer = await addUser(ctx, 'viewer');
    const duels = await addUser(ctx, 'duels');
    const r1 = await addRace(ctx, {
      season: 2026,
      round: 1,
      startAt: now - 14 * DAY,
      status: 'finished',
    });
    const r2 = await addRace(ctx, {
      season: 2026,
      round: 2,
      startAt: now - 2 * HOUR,
      status: finalStatus,
    });
    // A cancelled round never runs, so it cannot hold the season open.
    await addRace(ctx, {
      season: 2026,
      round: 3,
      startAt: now - DAY,
      status: 'cancelled',
    });
    await addScore(ctx, viewer, r1, 20);
    await addScore(ctx, viewer, r2, 41);
    await addScore(ctx, duels, r1, 30);
    await addScore(ctx, duels, r2, 20);
    await addStanding(ctx, viewer, 'viewer', 61, 5);
    await addStanding(ctx, duels, 'duels', 50, 30);
    return { now };
  });
}

describe('seasonRecap.getMyOffSeasonRecap', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('is null while the final round has not been scored', async () => {
    const t = convexTest(schema, modules);
    await seedSeason(t, 'locked');

    expect(
      await t
        .withIdentity({ subject: 'viewer' })
        .query(api.seasonRecap.getMyOffSeasonRecap, {}),
    ).toBeNull();
    const dashboard = await t
      .withIdentity({ subject: 'viewer' })
      .query(api.home.getDashboardPageData, {});
    expect(dashboard?.offSeason).toBeNull();
  });

  it('reports the finished season once every round is scored and nothing is open', async () => {
    const t = convexTest(schema, modules);
    await seedSeason(t, 'finished');

    const offSeason = await t
      .withIdentity({ subject: 'viewer' })
      .query(api.seasonRecap.getMyOffSeasonRecap, {});

    expect(offSeason).toEqual({
      season: 2026,
      champions: [expect.objectContaining({ username: 'duels' })],
      viewer: {
        username: 'viewer',
        // 61 Top 5 + 5 H2H: second on the season board behind "duels" (80).
        points: 66,
        rank: 2,
        players: 2,
        bestWeekend: {
          raceSlug: 'round-2-2026',
          raceName: 'Round 2 Grand Prix',
          round: 2,
          points: 41,
          rank: 1,
          players: 2,
        },
      },
    });

    // The SSR payload carries the same value the live query returns.
    const dashboard = await t
      .withIdentity({ subject: 'viewer' })
      .query(api.home.getDashboardPageData, {});
    expect(dashboard?.weekend).toBeNull();
    expect(dashboard?.offSeason).toEqual(offSeason);
  });

  it('names the champion but has no figures for a viewer who did not play', async () => {
    const t = convexTest(schema, modules);
    await seedSeason(t, 'finished');
    await t.run(async (ctx) => {
      await addUser(ctx, 'newcomer');
    });

    const offSeason = await t
      .withIdentity({ subject: 'newcomer' })
      .query(api.seasonRecap.getMyOffSeasonRecap, {});
    expect(offSeason?.champions.map((c) => c.username)).toEqual(['duels']);
    expect(offSeason?.viewer).toBeNull();
  });

  it('lists every player tied on points at the top', async () => {
    const t = convexTest(schema, modules);
    await seedSeason(t, 'finished');
    await t.run(async (ctx) => {
      const level = await addUser(ctx, 'level');
      await addStanding(ctx, level, 'level', 80, 0);
    });

    const offSeason = await t
      .withIdentity({ subject: 'viewer' })
      .query(api.seasonRecap.getMyOffSeasonRecap, {});
    expect(offSeason?.champions.map((c) => c.username).sort()).toEqual([
      'duels',
      'level',
    ]);
  });

  it('is gone once a race of the next season is open for picks', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(AFTER_TESTING);
    const t = convexTest(schema, modules);
    const { now } = await seedSeason(t, 'finished');
    await t.run(async (ctx) => {
      await addRace(ctx, {
        season: 2027,
        round: 1,
        startAt: now + 90 * DAY,
        status: 'upcoming',
      });
    });

    expect(
      await t
        .withIdentity({ subject: 'viewer' })
        .query(api.seasonRecap.getMyOffSeasonRecap, {}),
    ).toBeNull();
    const dashboard = await t
      .withIdentity({ subject: 'viewer' })
      .query(api.home.getDashboardPageData, {});
    expect(dashboard?.weekend?.race.season).toBe(2027);
    expect(dashboard?.offSeason).toBeNull();
  });

  it('is null for a signed-out caller', async () => {
    const t = convexTest(schema, modules);
    await seedSeason(t, 'finished');
    expect(await t.query(api.seasonRecap.getMyOffSeasonRecap, {})).toBeNull();
  });
});
