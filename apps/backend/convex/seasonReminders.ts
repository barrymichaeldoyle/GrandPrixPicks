import { HOUR, RateLimiter } from '@convex-dev/rate-limiter';
import {
  seasonPicksAnnounced,
  seasonPicksLockAt,
  seasonPicksOpenAt,
} from '@grandprixpicks/shared/seasonPicks';
import { ConvexError, v } from 'convex/values';

import { components, internal } from './_generated/api';
import { internalMutation, internalQuery, mutation } from './_generated/server';
import { loadNextUpcomingRace } from './lib/calendarRaces';
import { getCurrentSeason } from './lib/season';

/**
 * "Email me when picks open": the one thing a visitor can do between seasons.
 *
 * From the last race of a season to the first of the next there is no picker,
 * so a visitor who would have played has nothing to do and no reason to come
 * back. The landing page's `OffSeasonHero` takes an address instead, and
 * `sendPicksOpen` writes to it once, when the next season's picks open: its
 * season picks (1 January for 2027) if it is run before they lock, else its
 * first race. One email per address per season, and nothing else is ever
 * sent to it.
 */

// The form takes no account, and Convex never sees the visitor's address, so
// the limit is per email address with a site-wide ceiling well above honest
// use (the same shape as the news API waiting list).
const limiter = new RateLimiter(components.rateLimiter, {
  seasonReminderEmail: { kind: 'fixed window', rate: 5, period: HOUR },
  seasonReminder: { kind: 'fixed window', rate: 600, period: HOUR },
});

/** How many emails one `sendPicksOpen` run hands over. */
const SEND_BATCH = 100;

/**
 * Ask for one email when picks open for the next season. Asking twice is not
 * an error and says nothing about whether the address was already there.
 */
export const join = mutation({
  args: { email: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const email = args.email.trim().toLowerCase();
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new ConvexError('Enter a valid email address.');
    }
    const perEmail = await limiter.limit(ctx, 'seasonReminderEmail', {
      key: email,
    });
    const overall = perEmail.ok
      ? await limiter.limit(ctx, 'seasonReminder')
      : perEmail;
    if (!overall.ok) {
      throw new ConvexError('Too many requests. Wait, then try again.');
    }

    // Between seasons the current season is the one that just finished, so
    // the one being waited for is the next. If a race is already open, the
    // visitor is waiting for nothing: record the season in play, and
    // `sendPicksOpen` will reach them on its next run.
    const upcoming = await loadNextUpcomingRace(ctx, Date.now());
    const season = upcoming
      ? upcoming.season
      : (await getCurrentSeason(ctx)) + 1;

    const existing = await ctx.db
      .query('seasonReminders')
      .withIndex('by_season_and_email', (q) =>
        q.eq('season', season).eq('email', email),
      )
      .first();
    if (existing) {
      return null;
    }
    await ctx.db.insert('seasonReminders', {
      email,
      season,
      createdAt: Date.now(),
    });
    return null;
  },
});

/**
 * Who is waiting for a season, newest first.
 *
 * Run via:
 *   scripts/gpp.mjs run seasonReminders:list '{"season":2027}' --prod
 */
export const list = internalQuery({
  args: { season: v.number() },
  returns: v.object({
    waiting: v.number(),
    sent: v.number(),
    rows: v.array(
      v.object({
        email: v.string(),
        joinedAt: v.string(),
        sentAt: v.union(v.string(), v.null()),
      }),
    ),
  }),
  handler: async (ctx, args) => {
    const rows = await ctx.db
      .query('seasonReminders')
      .withIndex('by_season_and_email', (q) => q.eq('season', args.season))
      .take(1000);
    return {
      waiting: rows.filter((row) => row.sentAt === undefined).length,
      sent: rows.filter((row) => row.sentAt !== undefined).length,
      rows: rows
        .sort((a, b) => b.createdAt - a.createdAt)
        .map((row) => ({
          email: row.email,
          joinedAt: new Date(row.createdAt).toISOString(),
          sentAt:
            row.sentAt === undefined
              ? null
              : new Date(row.sentAt).toISOString(),
        })),
    };
  },
});

/**
 * Send the one email to everyone still waiting for `season`.
 *
 * Run by hand, never by a cron (`docs/season-rollover.md`):
 *   scripts/gpp.mjs run seasonReminders:sendPicksOpen '{"season":2027}' --prod --apply
 *
 * While the season's season picks are open and announced (from 1 January,
 * once `SEASON_PICKS_ANNOUNCED_AT` is set, to the start of testing, for 2027)
 * the email is about them, and it is sent on the same day
 * as the players' own (`seasonPicksOpen:send`). After they lock it is about
 * the first race, once that is open for picks. Either way an address gets
 * one: a row sent in January is not sent again in February. Before either is
 * open it refuses, so an early run sends nothing. Each row is marked in the same transaction that
 * schedules its email, so a second run never writes to the same address
 * twice. It hands over `SEND_BATCH` at a time: run it again while `remaining`
 * is true.
 */
export const sendPicksOpen = internalMutation({
  args: { season: v.number() },
  returns: v.union(
    v.object({ status: v.literal('not_open') }),
    v.object({
      status: v.literal('sent'),
      scheduled: v.number(),
      remaining: v.boolean(),
    }),
  ),
  handler: async (ctx, args) => {
    const now = Date.now();
    const openAt = seasonPicksOpenAt(args.season);
    const lockAt = seasonPicksLockAt(args.season);
    let about: { seasonPicksLockAt: number } | { raceName: string };
    if (
      openAt !== null &&
      lockAt !== null &&
      now >= openAt &&
      now < lockAt &&
      seasonPicksAnnounced(now)
    ) {
      about = { seasonPicksLockAt: lockAt };
    } else {
      const race = await loadNextUpcomingRace(ctx, now);
      if (!race || race.season !== args.season) {
        return { status: 'not_open' as const };
      }
      about = { raceName: race.name };
    }
    const waiting = await ctx.db
      .query('seasonReminders')
      .withIndex('by_season_and_sentAt', (q) =>
        q.eq('season', args.season).eq('sentAt', undefined),
      )
      .take(SEND_BATCH + 1);
    const batch = waiting.slice(0, SEND_BATCH);
    for (const row of batch) {
      await ctx.db.patch(row._id, { sentAt: now });
      await ctx.scheduler.runAfter(
        0,
        internal.emails.sendSeasonReminderEmail.send,
        {
          reminderId: row._id,
          to: row.email,
          season: args.season,
          ...about,
        },
      );
    }
    return {
      status: 'sent' as const,
      scheduled: batch.length,
      remaining: waiting.length > SEND_BATCH,
    };
  },
});
