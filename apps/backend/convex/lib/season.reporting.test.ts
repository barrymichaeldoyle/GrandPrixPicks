/// <reference types="vite/client" />

import { convexTest } from 'convex-test';
import { afterEach, describe, expect, it, vi } from 'vitest';

import schema from '../schema';
import { getCurrentSeason, getReportingSeason } from './season';

const modules = import.meta.glob('../**/*.ts');

// The day the 2027 calendar was seeded on prod, and a day after 2027 testing
// starts, when round 1 opens for picks (`weekendPicksOpenAt`).
const SEEDED_IN_DECEMBER = Date.UTC(2026, 11, 9, 12);
const AFTER_TESTING = Date.UTC(2027, 1, 25, 12);

type Ctx = Parameters<Parameters<ReturnType<typeof convexTest>['run']>[0]>[0];

async function addRace(
  ctx: Ctx,
  args: {
    season: number;
    round: number;
    startAt: number;
    status: 'upcoming' | 'finished';
  },
) {
  await ctx.db.insert('races', {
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

async function seedBothSeasons(t: ReturnType<typeof convexTest>) {
  await t.run(async (ctx) => {
    await addRace(ctx, {
      season: 2026,
      round: 23,
      startAt: Date.UTC(2026, 11, 6, 13),
      status: 'finished',
    });
    await addRace(ctx, {
      season: 2027,
      round: 1,
      startAt: Date.UTC(2027, 2, 14, 15),
      status: 'upcoming',
    });
    await addRace(ctx, {
      season: 2027,
      round: 2,
      startAt: Date.UTC(2027, 2, 21, 18),
      status: 'upcoming',
    });
  });
}

describe('getReportingSeason', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('stays on the finished season after next year is seeded', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(SEEDED_IN_DECEMBER);
    const t = convexTest(schema, modules);
    await seedBothSeasons(t);

    const seasons = await t.run(async (ctx) => ({
      current: await getCurrentSeason(ctx),
      reporting: await getReportingSeason(ctx),
    }));

    // The calendar and picks move to 2027; boards and stats keep showing
    // 2026 rather than an empty 2027 all winter.
    expect(seasons).toEqual({ current: 2027, reporting: 2026 });
  });

  it('moves with the picker once round 1 opens', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(AFTER_TESTING);
    const t = convexTest(schema, modules);
    await seedBothSeasons(t);

    const reporting = await t.run(async (ctx) => await getReportingSeason(ctx));

    expect(reporting).toBe(2027);
  });
});
