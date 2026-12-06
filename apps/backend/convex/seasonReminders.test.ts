/// <reference types="vite/client" />

import rateLimiter from '@convex-dev/rate-limiter/test';
import { seasonPicksLockAt } from '@grandprixpicks/shared/seasonPicks';
import { convexTest } from 'convex-test';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api, internal } from './_generated/api';
import schema from './schema';

const modules = import.meta.glob('./**/*.ts');

const NOW = Date.UTC(2026, 11, 20);
const DAY = 86_400_000;

function setup() {
  const t = convexTest(schema, modules);
  rateLimiter.register(t);
  return t;
}

type T = ReturnType<typeof setup>;

async function insertRace(
  t: T,
  race: { season: number; slug: string; status: 'upcoming' | 'finished' },
  startAt: number,
) {
  await t.run(async (ctx) => {
    await ctx.db.insert('races', {
      season: race.season,
      round: 1,
      name: 'Australian Grand Prix',
      slug: race.slug,
      status: race.status,
      raceStartAt: startAt,
      predictionLockAt: startAt,
      createdAt: 0,
      updatedAt: 0,
    });
  });
}

async function rows(t: T) {
  return await t.run(
    async (ctx) => await ctx.db.query('seasonReminders').take(50),
  );
}

describe('seasonReminders', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('files an off-season address under the next season, once', async () => {
    const t = setup();
    await insertRace(
      t,
      { season: 2026, slug: 'abu-dhabi-2026', status: 'finished' },
      NOW - 14 * DAY,
    );

    await t.mutation(api.seasonReminders.join, { email: ' Fan@Example.com ' });
    await t.mutation(api.seasonReminders.join, { email: 'fan@example.com' });

    expect(await rows(t)).toMatchObject([
      { email: 'fan@example.com', season: 2027 },
    ]);
  });

  it('refuses something that is not an address', async () => {
    const t = setup();
    await expect(
      t.mutation(api.seasonReminders.join, { email: 'not an address' }),
    ).rejects.toThrow('Enter a valid email address.');
    expect(await rows(t)).toHaveLength(0);
  });

  it('sends nothing until that season has a race open for picks', async () => {
    const t = setup();
    await insertRace(
      t,
      { season: 2026, slug: 'abu-dhabi-2026', status: 'finished' },
      NOW - 14 * DAY,
    );
    await t.mutation(api.seasonReminders.join, { email: 'fan@example.com' });

    expect(
      await t.mutation(internal.seasonReminders.sendPicksOpen, {
        season: 2027,
      }),
    ).toEqual({ status: 'not_open' });
    expect((await rows(t))[0].sentAt).toBeUndefined();
  });

  it('writes to each waiting address once', async () => {
    const t = setup();
    await insertRace(
      t,
      { season: 2026, slug: 'abu-dhabi-2026', status: 'finished' },
      NOW - 14 * DAY,
    );
    await t.mutation(api.seasonReminders.join, { email: 'fan@example.com' });
    await t.mutation(api.seasonReminders.join, { email: 'other@example.com' });
    await insertRace(
      t,
      { season: 2027, slug: 'australia-2027', status: 'upcoming' },
      NOW + 90 * DAY,
    );

    // Seeded is not open: 2027 weekends wait for testing to start.
    expect(
      await t.mutation(internal.seasonReminders.sendPicksOpen, {
        season: 2027,
      }),
    ).toEqual({ status: 'not_open' });
    vi.setSystemTime(seasonPicksLockAt(2027)!);
    expect(
      await t.mutation(internal.seasonReminders.sendPicksOpen, {
        season: 2027,
      }),
    ).toEqual({ status: 'sent', scheduled: 2, remaining: false });
    expect(
      await t.mutation(internal.seasonReminders.sendPicksOpen, {
        season: 2027,
      }),
    ).toEqual({ status: 'sent', scheduled: 0, remaining: false });
    expect(
      await t.query(internal.seasonReminders.list, { season: 2027 }),
    ).toMatchObject({ waiting: 0, sent: 2 });
  });
});
