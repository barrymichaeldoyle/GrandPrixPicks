import {
  seasonPicksAnnounced,
  seasonPicksLockAt,
  seasonPicksSeasons,
} from '@grandprixpicks/shared/seasonPicks';
import { v } from 'convex/values';

import { internal } from './_generated/api';
import type { Doc } from './_generated/dataModel';
import type { MutationCtx, QueryCtx } from './_generated/server';
import { internalMutation, internalQuery } from './_generated/server';
import { isFamilyPlayer } from './lib/familyPlayers';
import { wantsPushSeasonUpdates } from './lib/notificationChannels';
import {
  addUserPushTargets,
  dispatchPushTargets,
  type PushTargets,
} from './push';
import {
  previousFinalRace,
  wantsSeasonPicksOpenEmail,
} from './seasonPicksOpen';

/**
 * The last call before season picks lock: "2027 season picks lock in 24
 * hours", to every player who has not made theirs. Those who have hear
 * nothing.
 *
 * A push where the player has one and wants season updates there, and the
 * email otherwise, as the weekend reminders prefer push. The email is the
 * `season_lock` notification email (unsubscribe category `season_updates`)
 * and is cancelled at send time for a player who has picked since.
 *
 * Started by a cron 24 hours before `SEASON_PICKS_LOCK_AT`, unlike the
 * opening email: by then the picks have been announced and there is nothing
 * left to get ready. It refuses while the announcement switch is off, and
 * fires once per season behind its own `notificationCampaigns` key. Check the
 * audience with `inspect`:
 *   scripts/gpp.mjs run seasonPicksLock:inspect '{"season":2027}' --prod
 */

const HOUR = 3_600_000;
/** How long before the lock the reminder goes. */
const LEAD = 24 * HOUR;
/** Past this close to the lock, a missed start is not worth a late send. */
const TOO_LATE = 2 * HOUR;
const FANOUT_PAGE_SIZE = 100;

export function seasonPicksLockCampaignKey(season: number): string {
  return `season_picks_lock:${season}`;
}

/** "2027 season picks lock in 24 hours", shared by the email and the push. */
export function seasonPicksLockTitle(
  season: number,
  lockAt: number,
  now: number,
): string {
  const hours = Math.max(1, Math.round((lockAt - now) / HOUR));
  return `${season} season picks lock in ${hours} ${hours === 1 ? 'hour' : 'hours'}`;
}

/** An account that could still make season picks for `season`. */
async function stillToPick(
  ctx: Pick<QueryCtx, 'db'>,
  user: Doc<'users'>,
  season: number,
): Promise<boolean> {
  if (user.deletingAt !== undefined || isFamilyPlayer(user)) {
    return false;
  }
  return (
    (await ctx.db
      .query('seasonPicks')
      .withIndex('by_user_season', (q) =>
        q.eq('userId', user._id).eq('season', season),
      )
      .unique()) === null
  );
}

type StartStatus =
  | 'not_announced'
  | 'too_early'
  | 'locked'
  | 'already_sent'
  | 'no_previous_season'
  | 'started';

async function start(ctx: MutationCtx, season: number): Promise<StartStatus> {
  const now = Date.now();
  const lockAt = seasonPicksLockAt(season);
  if (lockAt === null || now >= lockAt - TOO_LATE) {
    return 'locked';
  }
  if (now < lockAt - LEAD) {
    return 'too_early';
  }
  if (!seasonPicksAnnounced(now)) {
    return 'not_announced';
  }
  const key = seasonPicksLockCampaignKey(season);
  if (
    await ctx.db
      .query('notificationCampaigns')
      .withIndex('by_key', (q) => q.eq('key', key))
      .unique()
  ) {
    return 'already_sent';
  }
  const race = await previousFinalRace(ctx, season);
  if (!race) {
    return 'no_previous_season';
  }
  await ctx.db.insert('notificationCampaigns', {
    key,
    cancelled: false,
    createdAt: now,
  });
  await ctx.scheduler.runAfter(0, internal.seasonPicksLock.fanout, {
    raceId: race._id,
    season,
    lockAt,
  });
  return 'started';
}

const startStatus = v.union(
  v.literal('not_announced'),
  v.literal('too_early'),
  v.literal('locked'),
  v.literal('already_sent'),
  v.literal('no_previous_season'),
  v.literal('started'),
);

/** Cron target, every 15 minutes. A no-op outside the last day. */
export const tick = internalMutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    for (const season of seasonPicksSeasons()) {
      const status = await start(ctx, season);
      if (status === 'started') {
        console.log(`Season picks lock reminder started for ${season}`);
      }
    }
    return null;
  },
});

/** The same start by hand, for a cron that missed its window. */
export const send = internalMutation({
  args: { season: v.number() },
  returns: v.object({ status: startStatus }),
  handler: async (ctx, args) => ({ status: await start(ctx, args.season) }),
});

export const fanout = internalMutation({
  args: {
    raceId: v.id('races'),
    season: v.number(),
    lockAt: v.number(),
    cursor: v.optional(v.union(v.string(), v.null())),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const page = await ctx.db.query('users').paginate({
      numItems: FANOUT_PAGE_SIZE,
      cursor: args.cursor ?? null,
    });
    const targets: PushTargets = { subscriptions: [], tokens: [] };
    for (const user of page.page) {
      if (!(await stillToPick(ctx, user, args.season))) {
        continue;
      }
      let pushed = false;
      if (wantsPushSeasonUpdates(user)) {
        const before = targets.subscriptions.length + targets.tokens.length;
        await addUserPushTargets(ctx, targets, user._id);
        pushed = targets.subscriptions.length + targets.tokens.length > before;
      }
      if (!pushed && wantsSeasonPicksOpenEmail(user)) {
        await ctx.runMutation(internal.notificationEmails.queue, {
          userId: user._id,
          raceId: args.raceId,
          kind: 'season_lock',
        });
      }
    }
    await dispatchPushTargets(ctx, targets, {
      title: seasonPicksLockTitle(args.season, args.lockAt, Date.now()),
      body: 'Pick the championship Top 5 before pre-season testing starts.',
      url: '/?utm_source=push&utm_medium=push&utm_campaign=season_picks_lock',
      category: 'season_update',
      // The campaign key, so cancelling the campaign stops queued pushes.
      eventKey: seasonPicksLockCampaignKey(args.season),
      expiresAt: args.lockAt,
    });
    if (!page.isDone) {
      await ctx.scheduler.runAfter(0, internal.seasonPicksLock.fanout, {
        ...args,
        cursor: page.continueCursor,
      });
    }
    return null;
  },
});

/** Dry run: who the reminder would reach, by channel. */
export const inspect = internalQuery({
  args: { season: v.number() },
  returns: v.object({
    alreadySent: v.boolean(),
    stillToPick: v.number(),
    push: v.number(),
    email: v.number(),
  }),
  handler: async (ctx, args) => {
    const campaign = await ctx.db
      .query('notificationCampaigns')
      .withIndex('by_key', (q) =>
        q.eq('key', seasonPicksLockCampaignKey(args.season)),
      )
      .unique();
    let toPick = 0;
    let push = 0;
    let email = 0;
    for await (const user of ctx.db.query('users')) {
      if (!(await stillToPick(ctx, user, args.season))) {
        continue;
      }
      toPick += 1;
      const hasDevice =
        wantsPushSeasonUpdates(user) &&
        ((await ctx.db
          .query('pushSubscriptions')
          .withIndex('by_user', (q) => q.eq('userId', user._id))
          .first()) !== null ||
          (await ctx.db
            .query('expoPushTokens')
            .withIndex('by_user', (q) => q.eq('userId', user._id))
            .first()) !== null);
      if (hasDevice) {
        push += 1;
      } else if (wantsSeasonPicksOpenEmail(user)) {
        email += 1;
      }
    }
    return { alreadySent: campaign !== null, stillToPick: toPick, push, email };
  },
});
