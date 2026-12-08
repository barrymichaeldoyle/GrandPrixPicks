import {
  seasonPicksLockAt,
  seasonPicksOpenAt,
} from '@grandprixpicks/shared/seasonPicks';
import { v } from 'convex/values';

import { internal } from './_generated/api';
import type { Doc } from './_generated/dataModel';
import type { QueryCtx } from './_generated/server';
import { internalMutation, internalQuery } from './_generated/server';
import { calendarRaces } from './lib/calendarRaces';
import { isFamilyPlayer } from './lib/familyPlayers';
import { wantsEmailSeasonUpdates } from './lib/notificationChannels';

/**
 * "Season picks are open": one email to every player with season update
 * emails on, the moment a season's season picks open (`SEASON_PICKS_OPEN_AT`
 * in `packages/shared/src/seasonPicks.ts`, 1 January for 2027).
 *
 * The season recap and its page promise this email, so it is sent by a cron
 * and not by hand: once per season, guarded by its own key in
 * `notificationCampaigns`, like the recap (`seasonWrapUp.ts`).
 *
 * The waiting list from the off-season hero (`seasonReminders`) is separate:
 * those addresses have no account and get their own one email.
 */

/** More rounds than any season has had; the calendar read is bounded by it. */
const MAX_ROUNDS = 40;

const FANOUT_PAGE_SIZE = 100;

export function seasonPicksOpenCampaignKey(season: number): string {
  return `season_picks_open:${season}`;
}

/**
 * The season whose season picks are open at `now` and not yet locked. Read
 * from the calendar year: season picks open on 1 January of their season.
 */
export function seasonWithOpenSeasonPicks(now: number): number | null {
  const season = new Date(now).getUTCFullYear();
  const openAt = seasonPicksOpenAt(season);
  const lockAt = seasonPicksLockAt(season);
  if (openAt === null || lockAt === null || now < openAt || now >= lockAt) {
    return null;
  }
  return season;
}

/**
 * The previous season's final race. A queued email names a race
 * (`notificationEmails.raceId`), and the new season is usually not seeded on
 * 1 January, so this mail hangs off the race the season recap used.
 */
async function previousFinalRace(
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

/** Hourly cron. Does nothing until season picks open, then fires once. */
export const announceIfDue = internalMutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const season = seasonWithOpenSeasonPicks(Date.now());
    if (season === null) {
      return null;
    }
    const key = seasonPicksOpenCampaignKey(season);
    if (
      await ctx.db
        .query('notificationCampaigns')
        .withIndex('by_key', (q) => q.eq('key', key))
        .unique()
    ) {
      return null;
    }
    const race = await previousFinalRace(ctx, season);
    if (!race) {
      return null;
    }
    // The campaign row is the once-only guard, written in the same
    // transaction that schedules the first page.
    await ctx.db.insert('notificationCampaigns', {
      key,
      cancelled: false,
      createdAt: Date.now(),
    });
    await ctx.scheduler.runAfter(0, internal.seasonPicksOpen.fanout, {
      raceId: race._id,
    });
    return null;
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
