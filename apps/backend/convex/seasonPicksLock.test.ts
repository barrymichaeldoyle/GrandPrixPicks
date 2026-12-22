/// <reference types="vite/client" />
import { convexTest } from 'convex-test';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { internal } from './_generated/api';
import type { Id } from './_generated/dataModel';
import { seasonPicksLockEmailCopy } from './emails/deliverNotificationEmail';
import schema from './schema';

const modules = import.meta.glob('./**/*.{ts,tsx}');

/** As in `seasonPicksOpen.test.ts`: the tests throw the announcement switch. */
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

const HOUR = 3_600_000;
const OPEN_AT = Date.parse('2027-01-01T00:00:00Z');
const LOCK_AT = Date.parse('2027-02-24T00:00:00Z');
const DUE = LOCK_AT - 24 * HOUR;

/**
 * Five accounts: `emailOnly` has no picks and no device, `phone` has no picks
 * and an app, `pushOff` has an app but season pushes off, `picked` has made
 * their picks, and a family player.
 */
async function seed() {
  const t = convexTest(schema, modules);
  const ids = await t.run(async (ctx) => {
    const at = Date.parse('2026-12-06T13:00:00Z');
    await ctx.db.insert('races', {
      season: 2026,
      round: 23,
      name: 'Abu Dhabi Grand Prix',
      slug: 'abu-dhabi-2026',
      status: 'finished',
      raceStartAt: at,
      predictionLockAt: at,
      createdAt: at,
      updatedAt: at,
    });
    const users: Record<string, Id<'users'>> = {};
    for (const [name, extra] of [
      ['emailOnly', { email: 'email@example.com' }],
      ['phone', { email: 'phone@example.com' }],
      ['pushOff', { email: 'off@example.com', pushSeasonUpdates: false }],
      ['picked', { email: 'picked@example.com' }],
    ] as const) {
      users[name] = await ctx.db.insert('users', {
        clerkUserId: `clerk_${name}`,
        username: name.toLowerCase(),
        ...extra,
        createdAt: at,
        updatedAt: at,
      });
    }
    users.family = await ctx.db.insert('users', {
      clerkUserId: 'family_1',
      displayName: 'Kid',
      managedBy: users.emailOnly,
      createdAt: at,
      updatedAt: at,
    });
    for (const name of ['phone', 'pushOff'] as const) {
      await ctx.db.insert('expoPushTokens', {
        userId: users[name]!,
        token: `ExponentPushToken[${name}]`,
        createdAt: at,
      });
    }
    await ctx.db.insert('seasonPicks', {
      userId: users.picked!,
      season: 2027,
      topFive: [],
      teammatePicks: [],
      submittedAt: at,
      updatedAt: at,
    });
    return { users };
  });
  return { t, ...ids };
}

describe('seasonPicksLock', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    switchAt.at = OPEN_AT;
  });
  afterEach(() => {
    vi.useRealTimers();
    switchAt.at = null;
  });

  it('waits for the last day, the switch, and gives up near the lock', async () => {
    const { t } = await seed();
    vi.setSystemTime(DUE - 60_000);
    expect(
      await t.mutation(internal.seasonPicksLock.send, { season: 2027 }),
    ).toEqual({ status: 'too_early' });
    switchAt.at = null;
    vi.setSystemTime(DUE);
    expect(
      await t.mutation(internal.seasonPicksLock.send, { season: 2027 }),
    ).toEqual({ status: 'not_announced' });
    switchAt.at = OPEN_AT;
    vi.setSystemTime(LOCK_AT - HOUR);
    expect(
      await t.mutation(internal.seasonPicksLock.send, { season: 2027 }),
    ).toEqual({ status: 'locked' });
  });

  it('pushes to a phone, emails the rest, and skips anyone who has picked', async () => {
    const { t, users } = await seed();
    vi.setSystemTime(DUE + 5 * 60_000);
    await t.mutation(internal.seasonPicksLock.send, { season: 2027 });
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    // A second run finds the campaign and starts nothing.
    expect(
      await t.mutation(internal.seasonPicksLock.send, { season: 2027 }),
    ).toEqual({ status: 'already_sent' });

    const emails = await t.run((ctx) =>
      ctx.db.query('notificationEmails').collect(),
    );
    expect(emails.map((email) => [email.userId, email.kind]).sort()).toEqual(
      [
        [users.emailOnly, 'season_lock'],
        [users.pushOff, 'season_lock'],
      ].sort(),
    );
    const pushes = await t.run((ctx) =>
      ctx.db.query('notificationDeliveries').collect(),
    );
    expect(
      pushes.map((push) => [push.userId, push.category, push.title]),
    ).toEqual([
      [users.phone, 'season_update', '2027 season picks lock in 24 hours'],
    ]);
    expect(pushes[0]?.expiresAt).toBe(LOCK_AT);

    expect(
      await t.query(internal.seasonPicksLock.inspect, { season: 2027 }),
    ).toEqual({ alreadySent: true, stillToPick: 3, push: 1, email: 2 });
  });

  it('cancels a queued email for a player who picks before it sends', async () => {
    const { t, users } = await seed();
    vi.setSystemTime(DUE);
    await t.mutation(internal.seasonPicksLock.send, { season: 2027 });
    // Delivery is off while the fan-out runs, so the job stays queued.
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    vi.stubEnv('NOTIFICATION_DELIVERY_ENABLED', 'true');
    vi.stubEnv('CONVEX_SITE_URL', 'https://test.convex.site');
    const job = (
      await t.run((ctx) => ctx.db.query('notificationEmails').collect())
    ).find((email) => email.userId === users.emailOnly)!;
    await t.run((ctx) =>
      ctx.db.insert('seasonPicks', {
        userId: users.emailOnly!,
        season: 2027,
        topFive: [],
        teammatePicks: [],
        submittedAt: DUE,
        updatedAt: DUE,
      }),
    );
    await t.mutation(internal.notificationEmails.send, { id: job._id });
    expect((await t.run((ctx) => ctx.db.get(job._id)))?.status).toBe(
      'cancelled',
    );
    vi.unstubAllEnvs();
  });
});

describe('season picks lock copy', () => {
  it('counts the hours left and dates the lock in the reader’s zone', () => {
    expect(
      seasonPicksLockEmailCopy(
        { season: 2027, lockAt: LOCK_AT },
        'America/New_York',
        DUE,
      ),
    ).toEqual({
      subject: '2027 season picks lock in 24 hours',
      headline: '2027 season picks lock in 24 hours',
      intro:
        "You haven't made your 2027 season picks. They lock when pre-season testing starts: Tue, 23 Feb, 19:00 GMT-5.",
      detail:
        "Your season picks also become your default picks, used for any weekend session you don't pick yourself.",
    });
  });
});
