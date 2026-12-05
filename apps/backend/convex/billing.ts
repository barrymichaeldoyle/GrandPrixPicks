import { v } from 'convex/values';

import { mutation, query } from './_generated/server';
import { findUserByClerkIdentity, getViewer } from './lib/auth';
import { calendarRaces } from './lib/calendarRaces';
import type { Plan } from './lib/entitlements';
import { resolvePlan } from './lib/entitlements';
import { getCurrentSeason } from './lib/season';

export function isTerminalPaddleWebhookEventStatus(
  status: 'processed' | 'ignored_user_not_found',
) {
  return status === 'processed';
}

/**
 * Idempotently grants a season pass for a Clerk user when Paddle confirms payment.
 */
export const grantSeasonPassFromPaddle = mutation({
  args: {
    clerkUserId: v.string(),
    clerkSubject: v.optional(v.string()),
    season: v.number(),
    webhookKey: v.string(),
    paddleEventId: v.optional(v.string()),
    paddleNotificationId: v.optional(v.string()),
    paddleCheckoutId: v.optional(v.string()),
    paddleProductId: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    if (args.webhookKey !== process.env.PADDLE_CONVEX_WEBHOOK_KEY) {
      throw new Error('Unauthorized webhook caller');
    }

    let existingEvent: {
      _id: string;
      status: 'processed' | 'ignored_user_not_found';
    } | null = null;

    if (args.paddleEventId) {
      existingEvent = await ctx.db
        .query('processedPaddleWebhookEvents')
        .withIndex('by_eventId', (q) => q.eq('eventId', args.paddleEventId!))
        .unique();

      if (
        existingEvent &&
        isTerminalPaddleWebhookEventStatus(existingEvent.status)
      ) {
        return {
          granted: true,
          created: false,
          duplicate: true,
        };
      }
    }

    const user = await findUserByClerkIdentity(ctx, {
      tokenIdentifier: args.clerkUserId,
      subject: args.clerkSubject,
    });

    if (!user) {
      if (args.paddleEventId) {
        if (existingEvent) {
          await ctx.db.patch(existingEvent._id as never, {
            eventType: 'transaction.completed',
            notificationId: args.paddleNotificationId,
            checkoutId: args.paddleCheckoutId,
            clerkUserId: args.clerkUserId,
            season: args.season,
            status: 'ignored_user_not_found',
          });
        } else {
          await ctx.db.insert('processedPaddleWebhookEvents', {
            eventId: args.paddleEventId,
            eventType: 'transaction.completed',
            notificationId: args.paddleNotificationId,
            checkoutId: args.paddleCheckoutId,
            clerkUserId: args.clerkUserId,
            season: args.season,
            status: 'ignored_user_not_found',
            createdAt: Date.now(),
          });
        }
      }
      return { granted: false, reason: 'user_not_found' as const };
    }

    const existingPass = await ctx.db
      .query('userSeasonPasses')
      .withIndex('by_user_season', (q) =>
        q.eq('userId', user._id).eq('season', args.season),
      )
      .unique();

    if (existingPass) {
      const patch: {
        paddleCheckoutId?: string;
        paddleProductId?: string;
      } = {};

      if (args.paddleCheckoutId && !existingPass.paddleCheckoutId) {
        patch.paddleCheckoutId = args.paddleCheckoutId;
      }
      if (args.paddleProductId && !existingPass.paddleProductId) {
        patch.paddleProductId = args.paddleProductId;
      }

      if (Object.keys(patch).length > 0) {
        await ctx.db.patch(existingPass._id, patch);
      }

      if (args.paddleEventId) {
        if (existingEvent) {
          await ctx.db.patch(existingEvent._id as never, {
            eventType: 'transaction.completed',
            notificationId: args.paddleNotificationId,
            checkoutId: args.paddleCheckoutId,
            clerkUserId: args.clerkUserId,
            season: args.season,
            status: 'processed',
          });
        } else {
          await ctx.db.insert('processedPaddleWebhookEvents', {
            eventId: args.paddleEventId,
            eventType: 'transaction.completed',
            notificationId: args.paddleNotificationId,
            checkoutId: args.paddleCheckoutId,
            clerkUserId: args.clerkUserId,
            season: args.season,
            status: 'processed',
            createdAt: Date.now(),
          });
        }
      }

      return { granted: true, created: false };
    }

    await ctx.db.insert('userSeasonPasses', {
      userId: user._id,
      season: args.season,
      paddleCheckoutId: args.paddleCheckoutId,
      paddleProductId: args.paddleProductId,
      createdAt: Date.now(),
    });

    if (args.paddleEventId) {
      if (existingEvent) {
        await ctx.db.patch(existingEvent._id as never, {
          eventType: 'transaction.completed',
          notificationId: args.paddleNotificationId,
          checkoutId: args.paddleCheckoutId,
          clerkUserId: args.clerkUserId,
          season: args.season,
          status: 'processed',
        });
      } else {
        await ctx.db.insert('processedPaddleWebhookEvents', {
          eventId: args.paddleEventId,
          eventType: 'transaction.completed',
          notificationId: args.paddleNotificationId,
          checkoutId: args.paddleCheckoutId,
          clerkUserId: args.clerkUserId,
          season: args.season,
          status: 'processed',
          createdAt: Date.now(),
        });
      }
    }

    return { granted: true, created: true };
  },
});

/**
 * The viewer's paid tier, on its own.
 *
 * `getMyLeagueUsage` already returns `isPro`, but it earns that answer by
 * counting every league a player has created and joined — the right shape for
 * the leagues page and far too much work for a caller that only wants to know
 * whether to render an ad. This is the same fact with none of the counting.
 *
 * Signed-out reads `free` rather than null, because that is the truthful answer
 * for anonymous visitors and it keeps callers from having to treat "no viewer"
 * as a third state.
 */
export const getMyPlan = query({
  args: {},
  handler: async (ctx): Promise<{ plan: Plan; isPro: boolean }> => {
    const viewer = await getViewer(ctx);
    if (!viewer) {
      return { plan: 'free', isPro: false };
    }

    const plan = await resolvePlan(
      ctx,
      viewer._id,
      await getCurrentSeason(ctx),
    );
    return { plan, isPro: plan === 'pro' };
  },
});

/**
 * Whether a season's pass can still be bought: true while one of its races
 * has yet to start.
 *
 * A pass covers one season, so after the final race there is nothing left to
 * sell. Derived from the calendar because `SEASON_PASS_SEASON` only moves by
 * hand (`docs/season-rollover.md`), and through the winter in between the
 * pricing page would otherwise keep charging for a season that is over. The
 * pricing page and the checkout route both ask this. The Paddle webhook does
 * not: a payment that has been taken is always honoured.
 */
export const isSeasonPassOnSale = query({
  args: { season: v.number() },
  returns: v.boolean(),
  handler: async (ctx, args) => {
    const now = Date.now();
    const races = await ctx.db
      .query('races')
      .withIndex('by_season_round', (q) => q.eq('season', args.season))
      .take(200);
    return calendarRaces(races).some(
      (race) => race.status !== 'cancelled' && race.raceStartAt > now,
    );
  },
});
