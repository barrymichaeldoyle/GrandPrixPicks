/// <reference types="vite/client" />
import { seasonPicksOpenAt } from '@grandprixpicks/shared/seasonPicks';
import { convexTest } from 'convex-test';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { internal } from './_generated/api';
import type { Id } from './_generated/dataModel';
import {
  seasonPicksOpenEmailCopy,
  seasonRecapNextSeasonLine,
  seasonRecapPicksOpenCopy,
} from './emails/deliverNotificationEmail';
import schema from './schema';

const modules = import.meta.glob('./**/*.{ts,tsx}');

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

const OPEN_AT = seasonPicksOpenAt(2027)!;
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

describe('seasonPicksOpen.send', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    switchAt.at = OPEN_AT;
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    switchAt.at = null;
  });

  it('refuses while the switch is off', async () => {
    switchAt.at = null;
    vi.setSystemTime(OPEN_AT + 60_000);
    const { t } = await seed();
    expect(
      await t.mutation(internal.seasonPicksOpen.send, { season: 2027 }),
    ).toEqual({ status: 'not_announced' });
  });

  it('refuses before season picks open and after they lock', async () => {
    vi.setSystemTime(OPEN_AT - 60_000);
    const { t } = await seed();
    expect(
      await t.mutation(internal.seasonPicksOpen.send, { season: 2027 }),
    ).toEqual({ status: 'not_open' });
    vi.setSystemTime(LOCK_AT);
    expect(
      await t.mutation(internal.seasonPicksOpen.send, { season: 2027 }),
    ).toEqual({ status: 'locked' });
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    expect(
      await t.run((ctx) => ctx.db.query('notificationEmails').collect()),
    ).toHaveLength(0);
  });

  it('queues one email per eligible player, once', async () => {
    vi.setSystemTime(OPEN_AT + 60_000);
    const { t, users, finalRace } = await seed();
    await t.mutation(internal.seasonPicksOpen.send, { season: 2027 });
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    // A second run finds the campaign and sends nothing.
    expect(
      await t.mutation(internal.seasonPicksOpen.send, { season: 2027 }),
    ).toEqual({ status: 'already_sent' });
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
    await t.mutation(internal.seasonPicksOpen.send, { season: 2027 });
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
    await t.mutation(internal.seasonPicksOpen.send, { season: 2027 });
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

  it('cancels it for a player who has already made their season picks', async () => {
    vi.stubEnv('NOTIFICATION_DELIVERY_ENABLED', 'true');
    vi.stubEnv('CONVEX_SITE_URL', 'https://test.convex.site');
    vi.setSystemTime(OPEN_AT + 60_000);
    const { t, users } = await seed();
    await t.run((ctx) =>
      ctx.db.insert('seasonPicks', {
        userId: users.player!,
        season: 2027,
        topFive: [],
        teammatePicks: [],
        submittedAt: OPEN_AT,
        updatedAt: OPEN_AT,
      }),
    );
    await t.mutation(internal.seasonPicksOpen.send, { season: 2027 });
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    const [job] = await t.run((ctx) =>
      ctx.db.query('notificationEmails').collect(),
    );
    await t.mutation(internal.notificationEmails.send, { id: job!._id });
    expect((await t.run((ctx) => ctx.db.get(job!._id)))?.status).toBe(
      'cancelled',
    );
  });
});

/** The recap's payload for a 2026 player, sent at `now`. */
async function recapPayload(now: number, picked = false) {
  vi.stubEnv('NOTIFICATION_DELIVERY_ENABLED', 'true');
  vi.stubEnv('CONVEX_SITE_URL', 'https://test.convex.site');
  vi.setSystemTime(now);
  const { t, users, finalRace } = await seed();
  await t.run(async (ctx) => {
    await ctx.db.insert('seasonStandings', {
      userId: users.player!,
      season: 2026,
      totalPoints: 40,
      raceCount: 1,
      username: 'player',
      updatedAt: 0,
    });
    if (picked) {
      await ctx.db.insert('seasonPicks', {
        userId: users.player!,
        season: 2027,
        topFive: [],
        teammatePicks: [],
        submittedAt: now,
        updatedAt: now,
      });
    }
  });
  await t.mutation(internal.notificationEmails.queue, {
    userId: users.player!,
    raceId: finalRace,
    kind: 'season_recap',
  });
  const [job] = await t.run((ctx) =>
    ctx.db.query('notificationEmails').collect(),
  );
  await t.mutation(internal.notificationEmails.send, { id: job!._id });
  const delivery = (
    await t.run((ctx) => ctx.db.system.query('_scheduled_functions').collect())
  ).find((fn) => fn.name.includes('deliverNotificationEmail'));
  return (delivery!.args[0] as { payload: Record<string, unknown> }).payload;
}

describe('season picks in the season recap email', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    switchAt.at = OPEN_AT;
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    switchAt.at = null;
  });

  it('asks for them while they are open', async () => {
    const payload = await recapPayload(OPEN_AT + 60_000);
    expect(payload.nextSeasonPicks).toBeUndefined();
    expect(payload.seasonPicksOpen).toMatchObject({
      season: 2027,
      lockAt: LOCK_AT,
    });
    expect(
      (payload.seasonPicksOpen as { picksUrl: string }).picksUrl,
    ).toContain('utm_campaign=season_recap');
  });

  it('leaves them out once made, and after the lock', async () => {
    expect(
      (await recapPayload(OPEN_AT + 60_000, true)).seasonPicksOpen,
    ).toBeUndefined();
    expect((await recapPayload(LOCK_AT)).seasonPicksOpen).toBeUndefined();
  });

  it('says when they open while the switch is off', async () => {
    switchAt.at = null;
    const payload = await recapPayload(OPEN_AT + 60_000);
    expect(payload.seasonPicksOpen).toBeUndefined();
    expect(payload.nextSeasonPicks).toMatchObject({ season: 2027 });
  });
});

describe('season picks copy', () => {
  it('dates the recap’s picks lock in the reader’s own zone', () => {
    expect(
      seasonRecapPicksOpenCopy(
        { season: 2027, lockAt: LOCK_AT },
        'America/New_York',
      ).body,
    ).toContain('picks lock on 23 February');
  });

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
      "2027 season picks open in December. Pick the championship Top 5 and the winner of every team-mate battle before testing starts on 24 February. We'll email you when they open.",
    );
  });
});
