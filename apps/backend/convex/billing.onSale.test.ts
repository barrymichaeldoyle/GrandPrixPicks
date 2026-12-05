import { convexTest } from 'convex-test';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { api } from './_generated/api';
import schema from './schema';

const modules = import.meta.glob('./**/*.ts');
const NOW = Date.UTC(2026, 11, 7);
const DAY = 24 * 60 * 60 * 1000;

type T = ReturnType<typeof convexTest>;

async function addRace(
  t: T,
  race: {
    season: number;
    slug: string;
    status: 'upcoming' | 'finished' | 'cancelled';
  },
  startAt: number,
) {
  await t.run(async (ctx) => {
    await ctx.db.insert('races', {
      season: race.season,
      round: 1,
      name: 'Grand Prix',
      slug: race.slug,
      status: race.status,
      raceStartAt: startAt,
      predictionLockAt: startAt,
      createdAt: 0,
      updatedAt: 0,
    });
  });
}

describe('billing.isSeasonPassOnSale', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('is on sale while a race of the season has yet to start', async () => {
    const t = convexTest(schema, modules);
    await addRace(
      t,
      { season: 2026, slug: 'qatar-2026', status: 'finished' },
      NOW - 8 * DAY,
    );
    await addRace(
      t,
      { season: 2026, slug: 'abu-dhabi-2026', status: 'upcoming' },
      NOW + DAY,
    );

    expect(
      await t.query(api.billing.isSeasonPassOnSale, { season: 2026 }),
    ).toBe(true);
  });

  it('stops once the final race has started, whatever next season holds', async () => {
    const t = convexTest(schema, modules);
    await addRace(
      t,
      { season: 2026, slug: 'abu-dhabi-2026', status: 'finished' },
      NOW - DAY,
    );
    await addRace(
      t,
      { season: 2027, slug: 'bahrain-2027', status: 'upcoming' },
      NOW + 90 * DAY,
    );

    expect(
      await t.query(api.billing.isSeasonPassOnSale, { season: 2026 }),
    ).toBe(false);
    expect(
      await t.query(api.billing.isSeasonPassOnSale, { season: 2027 }),
    ).toBe(true);
  });

  it('does not count a cancelled race or a season with no races', async () => {
    const t = convexTest(schema, modules);
    await addRace(
      t,
      { season: 2026, slug: 'imola-2026', status: 'cancelled' },
      NOW + DAY,
    );

    expect(
      await t.query(api.billing.isSeasonPassOnSale, { season: 2026 }),
    ).toBe(false);
    expect(
      await t.query(api.billing.isSeasonPassOnSale, { season: 2031 }),
    ).toBe(false);
  });
});
