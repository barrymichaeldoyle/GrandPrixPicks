/// <reference types="vite/client" />
import { convexTest } from 'convex-test';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { internal } from './_generated/api';
import type { Id } from './_generated/dataModel';
import {
  seasonPicksOpenEmailCopy,
  seasonRecapNextSeasonLine,
} from './emails/deliverNotificationEmail';
import schema from './schema';
import { seasonWithOpenSeasonPicks } from './seasonPicksOpen';

const modules = import.meta.glob('./**/*.{ts,tsx}');

const OPEN_AT = Date.parse('2027-01-01T00:00:00Z');
const LOCK_AT = Date.parse('2027-02-24T00:00:00Z');

/**
 * The 2026 final race (the email's anchor) and five accounts: one who will
 * get the email, one with season updates off, one with email suppressed, a
 * family player and a deleting account.
 */
async function seed() {
  const t = convexTest(schema, modules);
  const ids = await t.run(async (ctx) => {
    const at = Date.parse('2026-12-06T13:00:00Z');
    const finalRace = await ctx.db.insert('races', {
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
      ['player', { email: 'player@example.com' }],
      ['optedOut', { email: 'out@example.com', emailSeasonUpdates: false }],
      ['suppressed', { email: 'bounce@example.com', emailSuppressed: true }],
      ['deleting', { email: 'gone@example.com', deletingAt: at }],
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
      managedBy: users.player,
      createdAt: at,
      updatedAt: at,
    });
    return { finalRace, users };
  });
  return { t, ...ids };
}

describe('seasonWithOpenSeasonPicks', () => {
  it('is 2027 from the opening to the lock, and nothing either side', () => {
    expect(seasonWithOpenSeasonPicks(OPEN_AT - 1)).toBeNull();
    expect(seasonWithOpenSeasonPicks(OPEN_AT)).toBe(2027);
    expect(seasonWithOpenSeasonPicks(LOCK_AT - 1)).toBe(2027);
    expect(seasonWithOpenSeasonPicks(LOCK_AT)).toBeNull();
  });
});

describe('seasonPicksOpen.announceIfDue', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  it('sends nothing before season picks open', async () => {
    vi.setSystemTime(OPEN_AT - 60_000);
    const { t } = await seed();
    await t.mutation(internal.seasonPicksOpen.announceIfDue, {});
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    expect(
      await t.run((ctx) => ctx.db.query('notificationEmails').collect()),
    ).toHaveLength(0);
  });

  it('queues one email per eligible player, once', async () => {
    vi.setSystemTime(OPEN_AT + 60_000);
    const { t, users, finalRace } = await seed();
    await t.mutation(internal.seasonPicksOpen.announceIfDue, {});
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    // A second tick finds the campaign and does nothing.
    await t.mutation(internal.seasonPicksOpen.announceIfDue, {});
    await t.finishAllScheduledFunctions(vi.runAllTimers);

    const emails = await t.run((ctx) =>
      ctx.db.query('notificationEmails').collect(),
    );
    expect(emails.map((e) => [e.userId, e.kind, e.raceId])).toEqual([
      [users.player, 'season_open', finalRace],
    ]);
    expect(
      await t.query(internal.seasonPicksOpen.inspect, { season: 2027 }),
    ).toEqual({ alreadySent: true, recipients: 1 });
  });

  it('hands the email over with the season updates unsubscribe', async () => {
    vi.stubEnv('NOTIFICATION_DELIVERY_ENABLED', 'true');
    vi.stubEnv('CONVEX_SITE_URL', 'https://test.convex.site');
    vi.setSystemTime(OPEN_AT + 60_000);
    const { t } = await seed();
    await t.mutation(internal.seasonPicksOpen.announceIfDue, {});
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    const [job] = await t.run((ctx) =>
      ctx.db.query('notificationEmails').collect(),
    );
    await t.mutation(internal.notificationEmails.send, { id: job!._id });
    expect((await t.run((ctx) => ctx.db.get(job!._id)))?.status).toBe(
      'accepted',
    );
    const delivery = (
      await t.run((ctx) =>
        ctx.db.system.query('_scheduled_functions').collect(),
      )
    ).find((fn) => fn.name.includes('deliverNotificationEmail'));
    const args = delivery!.args[0] as {
      unsubscribeUrl: string;
      payload: Record<string, unknown>;
    };
    expect(args.unsubscribeUrl).toContain('category=season_updates');
    expect(args.payload).toMatchObject({
      kind: 'season_open',
      season: 2027,
      lockAt: LOCK_AT,
    });
    expect(String(args.payload.raceUrl)).toContain(
      'utm_campaign=season_picks_open',
    );
  });

  it('cancels a queued email once the picks have locked', async () => {
    vi.stubEnv('NOTIFICATION_DELIVERY_ENABLED', 'true');
    vi.stubEnv('CONVEX_SITE_URL', 'https://test.convex.site');
    vi.setSystemTime(OPEN_AT + 60_000);
    const { t } = await seed();
    await t.mutation(internal.seasonPicksOpen.announceIfDue, {});
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    const [job] = await t.run((ctx) =>
      ctx.db.query('notificationEmails').collect(),
    );
    vi.setSystemTime(LOCK_AT + 1);
    await t.mutation(internal.notificationEmails.send, { id: job!._id });
    expect((await t.run((ctx) => ctx.db.get(job!._id)))?.status).toBe(
      'cancelled',
    );
  });
});

describe('season picks copy', () => {
  it('dates the lock in the reader’s own zone', () => {
    expect(
      seasonPicksOpenEmailCopy(
        { season: 2027, lockAt: LOCK_AT },
        'America/New_York',
      ).intro,
    ).toContain('Tue, 23 Feb, 19:00');
    expect(
      seasonRecapNextSeasonLine(
        { season: 2027, openAt: OPEN_AT, lockAt: LOCK_AT },
        'Europe/London',
      ),
    ).toBe(
      "2027 season picks open on 1 January: the championship Top 5 and every team-mate battle, until testing starts on 24 February. We'll email you when they open.",
    );
  });
});
