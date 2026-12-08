/// <reference types="vite/client" />

import rateLimiter from '@convex-dev/rate-limiter/test';
import {
  seasonPicksLockAt,
  seasonPicksOpenAt,
} from '@grandprixpicks/shared/seasonPicks';
import { convexTest } from 'convex-test';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api, internal } from './_generated/api';
import { seasonOpenEmailCopy } from './emails/SeasonOpenEmail';
import schema from './schema';

const modules = import.meta.glob('./**/*.ts');

/**
 * The announcement switch (`SEASON_PICKS_ANNOUNCED_AT`) is off in the code, so
 * the tests throw it themselves: `switchAt.at` is the time it is set to.
 */
const switchAt = vi.hoisted(() => ({ at: null as number | null }));
vi.mock('@grandprixpicks/shared/seasonPicks', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@grandprixpicks/shared/seasonPicks')>();
  return {
    ...actual,
    get SEASON_PICKS_ANNOUNCED_AT() {
      return switchAt.at;
    },
    seasonPicksAnnounced: (now: number, at: number | null = switchAt.at) =>
      at !== null && now >= at,
  };
});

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

  it('sends about season picks while they are open, and never twice', async () => {
    switchAt.at = seasonPicksOpenAt(2027);
    const t = setup();
    await insertRace(
      t,
      { season: 2026, slug: 'abu-dhabi-2026', status: 'finished' },
      NOW - 14 * DAY,
    );
    await t.mutation(api.seasonReminders.join, { email: 'fan@example.com' });

    vi.setSystemTime(seasonPicksOpenAt(2027)!);
    expect(
      await t.mutation(internal.seasonReminders.sendPicksOpen, {
        season: 2027,
      }),
    ).toEqual({ status: 'sent', scheduled: 1, remaining: false });
    const [scheduled] = await t.run((ctx) =>
      ctx.db.system.query('_scheduled_functions').collect(),
    );
    expect(scheduled!.args[0]).toMatchObject({
      to: 'fan@example.com',
      season: 2027,
      seasonPicksLockAt: seasonPicksLockAt(2027),
    });

    // Round 1 opening in February finds nobody left to write to.
    await insertRace(
      t,
      { season: 2027, slug: 'australia-2027', status: 'upcoming' },
      NOW + 90 * DAY,
    );
    vi.setSystemTime(seasonPicksLockAt(2027)!);
    expect(
      await t.mutation(internal.seasonReminders.sendPicksOpen, {
        season: 2027,
      }),
    ).toEqual({ status: 'sent', scheduled: 0, remaining: false });
    switchAt.at = null;
  });

  it('waits for the round 1 email while the switch is off', async () => {
    const t = setup();
    await insertRace(
      t,
      { season: 2026, slug: 'abu-dhabi-2026', status: 'finished' },
      NOW - 14 * DAY,
    );
    await t.mutation(api.seasonReminders.join, { email: 'fan@example.com' });
    vi.setSystemTime(seasonPicksOpenAt(2027)! + DAY);
    expect(
      await t.mutation(internal.seasonReminders.sendPicksOpen, {
        season: 2027,
      }),
    ).toEqual({ status: 'not_open' });
  });
});

describe('seasonOpenEmailCopy', () => {
  it('is about season picks when they are open, else the first race', () => {
    expect(
      seasonOpenEmailCopy({
        season: 2027,
        seasonPicksLockAt: seasonPicksLockAt(2027)!,
      }),
    ).toMatchObject({
      subject: '2027 season picks are open',
      action: 'Make my season picks',
    });
    expect(
      seasonOpenEmailCopy({
        season: 2027,
        seasonPicksLockAt: seasonPicksLockAt(2027)!,
      }).body,
    ).toContain('testing starts on 24 February');
    expect(
      seasonOpenEmailCopy({ season: 2027, raceName: 'Bahrain Grand Prix' }),
    ).toMatchObject({
      subject: '2027 picks are open: Bahrain Grand Prix',
      action: 'Make my picks',
    });
  });
});
