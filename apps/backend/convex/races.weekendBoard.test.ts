/// <reference types="vite/client" />

import { convexTest } from 'convex-test';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from './_generated/api';
import schema from './schema';

const modules = import.meta.glob('./**/*.ts');

const NOW = Date.UTC(2027, 1, 1);
const DAY = 86_400_000;

async function seed(options: { openerStartedAgo?: number }) {
  const t = convexTest(schema, modules);
  await t.run(async (ctx) => {
    const finale = NOW - 57 * DAY;
    await ctx.db.insert('races', {
      season: 2026,
      round: 23,
      name: 'Abu Dhabi Grand Prix',
      slug: 'abu-dhabi-2026',
      status: 'finished',
      raceStartAt: finale,
      predictionLockAt: finale - DAY,
      qualiLockAt: finale - DAY,
      createdAt: 0,
      updatedAt: 0,
    });
    const opener =
      options.openerStartedAgo === undefined
        ? NOW + 41 * DAY
        : NOW - options.openerStartedAgo + DAY;
    await ctx.db.insert('races', {
      season: 2027,
      round: 1,
      name: 'Bahrain Grand Prix',
      slug: 'bahrain-2027',
      status: options.openerStartedAgo === undefined ? 'upcoming' : 'locked',
      raceStartAt: opener,
      predictionLockAt: opener - DAY,
      qualiLockAt: opener - DAY,
      createdAt: 0,
      updatedAt: 0,
    });
  });
  return t;
}

describe('getWeekendLeaderboardRace with no season asked for', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('stays on last season’s finale until the new season has a session', async () => {
    const t = await seed({});
    const race = await t.query(api.races.getWeekendLeaderboardRace, {});
    expect(race?.slug).toBe('abu-dhabi-2026');
  });

  it('moves to the opener once its qualifying has locked', async () => {
    const t = await seed({ openerStartedAgo: 60_000 });
    const race = await t.query(api.races.getWeekendLeaderboardRace, {});
    expect(race?.slug).toBe('bahrain-2027');
  });
});
