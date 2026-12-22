import {
  seasonPicksAnnounced,
  seasonPicksLockAt,
  seasonPicksOpenAt,
} from '@grandprixpicks/shared/seasonPicks';
import { v } from 'convex/values';

import { internal } from './_generated/api';
import type { Doc, Id } from './_generated/dataModel';
import type { QueryCtx } from './_generated/server';
import { internalMutation, internalQuery } from './_generated/server';
import { calendarRaces } from './lib/calendarRaces';
import { isFamilyPlayer } from './lib/familyPlayers';
import { wantsEmailSeasonUpdates } from './lib/notificationChannels';

/**
 * "Season picks are open": one email to every player with season update
 * emails on, the moment a season's season picks open (`SEASON_PICKS_OPEN_AT`
 * in `packages/shared/src/seasonPicks.ts`, 22 December 2026 for 2027). A
 * player who has made theirs before it is sent does not get it.
 *
 * Sent by hand, not by a cron: season picks may open before the rest of the
 * new season's work is ready, and the email should not go out until it is.
 * `send` refuses before the picks open, before they are announced
 * (`SEASON_PICKS_ANNOUNCED_AT`) and after they lock, and fires once
 * per season, guarded by its own key in `notificationCampaigns`, like the
 * recap (`seasonWrapUp.ts`). Check the audience first with `inspect`:
 *   scripts/gpp.mjs run seasonPicksOpen:inspect '{"season":2027}' --prod
 *   scripts/gpp.mjs run seasonPicksOpen:send '{"season":2027}' --prod --apply
 *
 * The waiting list from the off-season hero (`seasonReminders`) is separate:
 * those addresses have no account and get their own one email, sent by hand
 * the same day with `seasonReminders:sendPicksOpen`.
 */

/** More rounds than any season has had; the calendar read is bounded by it. */
const MAX_ROUNDS = 40;

const FANOUT_PAGE_SIZE = 100;

export function seasonPicksOpenCampaignKey(season: number): string {
  return `season_picks_open:${season}`;
}

/**
 * The previous season's final race. A queued email names a race
 * (`notificationEmails.raceId`), and the new season is usually not seeded on
 * 1 January, so this mail hangs off the race the season recap used.
 */
export async function previousFinalRace(
  ctx: Pick<QueryCtx, 'db'>,
  season: number,
): Promise<Doc<'races'> | null> {
  const races = calendarRaces(
    await ctx.db
      .query('races')
      .withIndex('by_season_round', (q) => q.eq('season', season - 1))
      .take(MAX_ROUNDS),
  ).filter((race) => race.status !== 'cancelled');
  if (races.length === 0) {
    return null;
  }
  return races.reduce((last, race) => (race.round > last.round ? race : last));
}

/** Who gets it: an account with an address that wants season updates. */
export function wantsSeasonPicksOpenEmail(user: Doc<'users'>): boolean {
  return (
    user.email !== undefined &&
    user.deletingAt === undefined &&
    !isFamilyPlayer(user) &&
    wantsEmailSeasonUpdates(user)
  );
}

/** Whether a player has made their season picks for `season`. */
export async function hasSeasonPicks(
  ctx: Pick<QueryCtx, 'db'>,
  userId: Id<'users'>,
  season: number,
): Promise<boolean> {
  const row = await ctx.db
    .query('seasonPicks')
    .withIndex('by_user_season', (q) =>
      q.eq('userId', userId).eq('season', season),
    )
    .unique();
  return row !== null;
}

/**
 * Start the email for `season`. Run by hand once the season's work is ready
 * (see the module comment). Safe to run twice: the second run finds the
 * campaign row and sends nothing.
 */
export const send = internalMutation({
  args: { season: v.number() },
  returns: v.object({
    status: v.union(
      v.literal('not_open'),
      v.literal('not_announced'),
      v.literal('locked'),
      v.literal('already_sent'),
      v.literal('no_previous_season'),
      v.literal('started'),
    ),
  }),
  handler: async (ctx, args) => {
    const now = Date.now();
    const openAt = seasonPicksOpenAt(args.season);
    const lockAt = seasonPicksLockAt(args.season);
    if (openAt === null || lockAt === null || now < openAt) {
      return { status: 'not_open' as const };
    }
    if (now >= lockAt) {
      return { status: 'locked' as const };
    }
    // The email sends players to the dashboard's season picks card, which
    // does not exist until the switch is thrown (`SEASON_PICKS_ANNOUNCED_AT`).
    if (!seasonPicksAnnounced(now)) {
      return { status: 'not_announced' as const };
    }
    const key = seasonPicksOpenCampaignKey(args.season);
    if (
      await ctx.db
        .query('notificationCampaigns')
        .withIndex('by_key', (q) => q.eq('key', key))
        .unique()
    ) {
      return { status: 'already_sent' as const };
    }
    const race = await previousFinalRace(ctx, args.season);
    if (!race) {
      return { status: 'no_previous_season' as const };
    }
    // The campaign row is the once-only guard, written in the same
    // transaction that schedules the first page.
    await ctx.db.insert('notificationCampaigns', {
      key,
      cancelled: false,
      createdAt: now,
    });
    await ctx.scheduler.runAfter(0, internal.seasonPicksOpen.fanout, {
      raceId: race._id,
    });
    return { status: 'started' as const };
  },
});

export const fanout = internalMutation({
  args: {
    raceId: v.id('races'),
    cursor: v.optional(v.union(v.string(), v.null())),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const page = await ctx.db.query('users').paginate({
      numItems: FANOUT_PAGE_SIZE,
      cursor: args.cursor ?? null,
    });
    for (const user of page.page) {
      if (wantsSeasonPicksOpenEmail(user)) {
        await ctx.runMutation(internal.notificationEmails.queue, {
          userId: user._id,
          raceId: args.raceId,
          kind: 'season_open',
        });
      }
    }
    if (!page.isDone) {
      await ctx.scheduler.runAfter(0, internal.seasonPicksOpen.fanout, {
        raceId: args.raceId,
        cursor: page.continueCursor,
      });
    }
    return null;
  },
});

/** Dry run for the operator: how many players the email would reach. */
export const inspect = internalQuery({
  args: { season: v.number() },
  returns: v.object({
    alreadySent: v.boolean(),
    recipients: v.number(),
  }),
  handler: async (ctx, args) => {
    const campaign = await ctx.db
      .query('notificationCampaigns')
      .withIndex('by_key', (q) =>
        q.eq('key', seasonPicksOpenCampaignKey(args.season)),
      )
      .unique();
    let recipients = 0;
    for await (const user of ctx.db.query('users')) {
      if (wantsSeasonPicksOpenEmail(user)) {
        recipients += 1;
      }
    }
    return { alreadySent: campaign !== null, recipients };
  },
});
