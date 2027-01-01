import type { WithoutSystemFields } from 'convex/server';
import { isFamilyPlayerId } from './lib/familyPlayers';
import { sanitizeInternalPath } from '@grandprixpicks/shared/internalPath';
import {
  NOTIFICATION_FILTER_VALUES,
  NOTIFICATION_TYPES_BY_FILTER,
  type NotificationFilter,
} from '@grandprixpicks/shared/notifications';
import { defaultPicksApplyTo } from '@grandprixpicks/shared/seasonPicks';
import { paginationOptsValidator } from 'convex/server';
import { v } from 'convex/values';

import { internal } from './_generated/api';
import type { Doc, Id } from './_generated/dataModel';
import type { MutationCtx, QueryCtx } from './_generated/server';
import { internalMutation, mutation, query } from './_generated/server';
import { getViewer, requireViewer } from './lib/auth';
import { scheduleLiveScoring } from './liveScoring';
import { isOwnPick } from './lib/ownPicks';
import { sessionTypeValidator } from './lib/validators';

/**
 * Ceiling on the unread badge. Past this the UI says "99+" rather than paying
 * to count a number nobody reads precisely.
 */
const UNREAD_COUNT_LIMIT = 99;

/**
 * How many unread rows one "mark all read" clears. High enough to cover any
 * realistic backlog in a single transaction; a reader deeper than this taps
 * again.
 */
const MARK_ALL_READ_LIMIT = 500;

/**
 * How far back the per-category counts look. They feed small rail badges, so
 * an exact number across an unbounded history is not worth the read; past this
 * the payload says `truncated` and the UI renders "N+".
 */
const COUNT_SCAN_LIMIT = 200;

const notificationFilterValidator = v.union(
  ...NOTIFICATION_FILTER_VALUES.map((value) => v.literal(value)),
);

// ============ Public queries ============

/**
 * Paginated notification history, newest first, narrowed by the reader's
 * filters.
 *
 * The filters belong here rather than on the client so an empty result means
 * empty, and `isDone` means there is genuinely no more of this category.
 */
/**
 * Every bell write goes through here. A family player has no login, so
 * nobody would ever read one: none is written.
 */
export async function insertInAppNotification(
  ctx: MutationCtx,
  notification: WithoutSystemFields<Doc<'inAppNotifications'>>,
) {
  if (await isFamilyPlayerId(ctx, notification.userId)) {
    return null;
  }
  return await ctx.db.insert('inAppNotifications', notification);
}

export const getMyNotifications = query({
  args: {
    paginationOpts: paginationOptsValidator,
    filter: v.optional(notificationFilterValidator),
    unreadOnly: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const viewer = await getViewer(ctx);
    if (!viewer) {
      // A pagination result has to keep its shape, so signal "nothing here"
      // with an exhausted page. Auth-readiness is `getMyUnreadCount`'s null.
      return { page: [], isDone: true, continueCursor: '' };
    }

    // Unread-only rides its own index rather than scanning the history and
    // discarding read rows: a reader with a year of read notifications and one
    // unread should cost one row, not a year of them.
    const base = args.unreadOnly
      ? ctx.db
          .query('inAppNotifications')
          .withIndex('by_user_unread_created', (q) =>
            q.eq('userId', viewer._id).eq('readAt', undefined),
          )
      : ctx.db
          .query('inAppNotifications')
          .withIndex('by_user_created', (q) => q.eq('userId', viewer._id));

    const types = notificationTypesForFilter(args.filter);
    const ordered = base.order('desc');
    // query-hygiene-ignore db-filter: the category is a set of `type` values
    // (Results is two of them), so an index range would need one index per
    // category plus a second copy for the unread variant, and Results would
    // still have to merge two paginated streams by hand. The scan this costs
    // is bounded to the one signed-in user's own notifications — around a
    // hundred a season — and only runs when they pick a
    // category. Revisit if per-user history ever reaches the thousands.
    const scoped = types
      ? ordered.filter((q) =>
          q.or(...types.map((type) => q.eq(q.field('type'), type))),
        )
      : ordered;

    const result = await scoped.paginate(args.paginationOpts);

    // Only new-follower rows show a player, so only they cost a read, once per
    // follower on the page. Colours are read live, not frozen like the name.
    const actorIds = [
      ...new Set(result.page.flatMap((row) => row.actorUserId ?? [])),
    ];
    const actors = new Map(
      await Promise.all(
        actorIds.map(async (id) => [id, await ctx.db.get(id)] as const),
      ),
    );

    return {
      ...result,
      page: result.page.map((row) => {
        const actor = row.actorUserId && actors.get(row.actorUserId);
        return {
          ...row,
          actorHelmetColor: actor?.helmetColor,
          actorCarColor: actor?.carColor,
          actorAccessory: actor?.accessory,
        };
      }),
    };
  },
});

/** `null` for the unfiltered view, so callers can skip the predicate. */
function notificationTypesForFilter(
  filter: NotificationFilter | undefined,
): readonly string[] | null {
  if (!filter || filter === 'all') {
    return null;
  }
  return NOTIFICATION_TYPES_BY_FILTER[filter];
}

/**
 * Per-category totals for the filter rail and the mobile chip row.
 *
 * Counted here for the same reason the list is filtered here: a badge should
 * describe the whole available history rather than the currently loaded page.
 */
export const getMyNotificationCounts = query({
  args: {},
  handler: async (ctx) => {
    const viewer = await getViewer(ctx);
    if (!viewer) {
      return null;
    }

    const scanned = await ctx.db
      .query('inAppNotifications')
      .withIndex('by_user_created', (q) => q.eq('userId', viewer._id))
      .order('desc')
      .take(COUNT_SCAN_LIMIT + 1);

    const rows = scanned.slice(0, COUNT_SCAN_LIMIT);
    // Built from the filter list so a new category cannot be forgotten here.
    const counts = Object.fromEntries(
      NOTIFICATION_FILTER_VALUES.map((filter) => [
        filter,
        { total: 0, unread: 0 },
      ]),
    ) as Record<NotificationFilter, { total: number; unread: number }>;

    for (const row of rows) {
      for (const filter of NOTIFICATION_FILTER_VALUES) {
        const types = notificationTypesForFilter(filter);
        if (types && !types.includes(row.type)) {
          continue;
        }
        counts[filter].total += 1;
        if (!row.readAt) {
          counts[filter].unread += 1;
        }
      }
    }

    return { counts, truncated: scanned.length > COUNT_SCAN_LIMIT };
  },
});

/**
 * Unread total for the header bell and the page heading, independent of how far
 * the reader has paged. Reads only unread rows off `by_user_unread`, so it stays
 * cheap as history grows.
 */
export const getMyUnreadCount = query({
  args: {},
  handler: async (ctx) => {
    const viewer = await getViewer(ctx);
    if (!viewer) {
      return null;
    }

    const unread = await ctx.db
      .query('inAppNotifications')
      .withIndex('by_user_unread', (q) =>
        q.eq('userId', viewer._id).eq('readAt', undefined),
      )
      .take(UNREAD_COUNT_LIMIT + 1);

    return {
      count: unread.slice(0, UNREAD_COUNT_LIMIT).length,
      // The badge renders "99+" rather than claiming a precise number it did
      // not count.
      hasMore: unread.length > UNREAD_COUNT_LIMIT,
    };
  },
});

/**
 * How far back the new-follower dedupe looks. A follower who unfollows and
 * follows again inside this window makes no second row; past it the bell
 * tells the truth, which is that they did follow again.
 */
const NEW_FOLLOWER_DEDUPE_SCAN = 100;

/**
 * Tells a player someone followed them. In-app only: it is not worth a push,
 * and there is no preference for it to respect.
 */
export async function createNewFollowerNotification(
  ctx: MutationCtx,
  follower: Doc<'users'>,
  followee: Doc<'users'>,
) {
  if (!follower.username || followee.deletingAt !== undefined) {
    return;
  }
  const recent = await ctx.db
    .query('inAppNotifications')
    .withIndex('by_user_created', (q) => q.eq('userId', followee._id))
    .order('desc')
    .take(NEW_FOLLOWER_DEDUPE_SCAN);
  if (
    recent.some(
      (row) => row.type === 'new_follower' && row.actorUserId === follower._id,
    )
  ) {
    return;
  }
  await insertInAppNotification(ctx, {
    userId: followee._id,
    type: 'new_follower',
    createdAt: Date.now(),
    actorUserId: follower._id,
    actorUsername: follower.username,
    actorDisplayName: follower.displayName,
    linkPath: `/p/${follower.username}`,
  });
}

// ============ Public mutations ============

export const markAllRead = mutation({
  args: {},
  handler: async (ctx) => {
    const viewer = requireViewer(await getViewer(ctx));
    const now = Date.now();

    // Everything unread, not just the newest page: the reader can now page
    // back through their whole history, so "mark all read" has to mean all.
    const unread = await ctx.db
      .query('inAppNotifications')
      .withIndex('by_user_unread', (q) =>
        q.eq('userId', viewer._id).eq('readAt', undefined),
      )
      .take(MARK_ALL_READ_LIMIT);

    for (const n of unread) {
      await ctx.db.patch(n._id, { readAt: now });
    }
  },
});

export const markRead = mutation({
  args: {
    notificationId: v.id('inAppNotifications'),
  },
  handler: async (ctx, args) => {
    const viewer = requireViewer(await getViewer(ctx));
    const now = Date.now();

    const notification = await ctx.db.get(args.notificationId);
    if (!notification || notification.userId !== viewer._id) {
      return;
    }
    if (!notification.readAt) {
      await ctx.db.patch(args.notificationId, { readAt: now });
    }
  },
});

// ============ Internal mutations (triggered by other Convex functions) ============

/**
 * A session's points as the player knows them: Top 5 plus team-mate picks.
 *
 * Result notifications used to carry `scores.points`, the Top 5 alone, so a
 * player with 6 from the Top 5 and 7 from the duels was told "+6 pts" for a
 * 13-point session. Undefined when neither game has been scored yet.
 */
export async function sessionPointsFor(
  ctx: QueryCtx,
  userId: Id<'users'>,
  raceId: Id<'races'>,
  sessionType: Doc<'scores'>['sessionType'],
): Promise<number | undefined> {
  const [top5, h2h] = await Promise.all([
    ctx.db
      .query('scores')
      .withIndex('by_user_race_session', (q) =>
        q
          .eq('userId', userId)
          .eq('raceId', raceId)
          .eq('sessionType', sessionType),
      )
      .unique(),
    ctx.db
      .query('h2hScores')
      .withIndex('by_user_race_session', (q) =>
        q
          .eq('userId', userId)
          .eq('raceId', raceId)
          .eq('sessionType', sessionType),
      )
      .unique(),
  ]);
  if (!top5 && !h2h) {
    return undefined;
  }
  return (top5?.points ?? 0) + (h2h?.points ?? 0);
}

/**
 * Bring a player's result notifications for one session up to their current
 * total. Silent: it never touches `readAt` or `createdAt`, so a late duel score
 * or a rescore cannot re-surface a notice (see the silent-rescore invariant).
 */
export async function refreshResultNotificationPoints(
  ctx: MutationCtx,
  userId: Id<'users'>,
  raceId: Id<'races'>,
  sessionType: Doc<'scores'>['sessionType'],
): Promise<number> {
  let points: number | undefined;
  let loaded = false;
  let patched = 0;
  for (const type of ['results_published', 'results_amended'] as const) {
    const notification = await ctx.db
      .query('inAppNotifications')
      .withIndex('by_user_type_raceId_and_sessionType', (q) =>
        q
          .eq('userId', userId)
          .eq('type', type)
          .eq('raceId', raceId)
          .eq('sessionType', sessionType),
      )
      .first();
    if (!notification) {
      continue;
    }
    if (!loaded) {
      points = await sessionPointsFor(ctx, userId, raceId, sessionType);
      loaded = true;
    }
    if (points !== undefined && notification.points !== points) {
      await ctx.db.patch(notification._id, { points });
      patched += 1;
    }
  }
  return patched;
}

/**
 * The "results are in" notice for one player and session, created once and
 * kept current after that. Points are read here rather than passed in, because
 * the Top 5 and the duels are scored in separate mutations and either can land
 * first.
 */
export async function upsertResultsNotification(
  ctx: MutationCtx,
  args: {
    userId: Id<'users'>;
    raceId: Id<'races'>;
    sessionType: Doc<'scores'>['sessionType'];
    raceName: string;
    raceSlug: string;
  },
) {
  const points = await sessionPointsFor(
    ctx,
    args.userId,
    args.raceId,
    args.sessionType,
  );
  // Upsert: one results notification per user/race/session
  const existing = await ctx.db
    .query('inAppNotifications')
    .withIndex('by_user_type_raceId_and_sessionType', (q) =>
      q
        .eq('userId', args.userId)
        .eq('type', 'results_published')
        .eq('raceId', args.raceId)
        .eq('sessionType', args.sessionType),
    )
    .first();

  if (existing) {
    // Quietly keep the points current. Don't reset readAt: silent
    // corrections shouldn't re-surface this — official amendments announce
    // themselves through a dedicated results_amended notification instead.
    await ctx.db.patch(existing._id, { points });
  } else {
    await insertInAppNotification(ctx, {
      userId: args.userId,
      type: 'results_published',
      raceId: args.raceId,
      sessionType: args.sessionType,
      raceName: args.raceName,
      raceSlug: args.raceSlug,
      points,
      createdAt: Date.now(),
    });
  }
}

/** Called from feed.writeFeedEventsForSession after scores are published. */
export const createResultsNotification = internalMutation({
  args: {
    userId: v.id('users'),
    raceId: v.id('races'),
    sessionType: sessionTypeValidator,
    raceName: v.string(),
    raceSlug: v.string(),
  },
  handler: async (ctx, args) => {
    await upsertResultsNotification(ctx, args);
  },
});

/**
 * Notify players who received the original result notice that its results were
 * amended (e.g. a stewards' decision changed the classification). Scheduled
 * from results.checkScoringComplete after rescoring finishes, so the points
 * on the notification are the corrected ones. Upserts one notification per
 * user/race/session and re-surfaces it as unread on repeat amendments.
 */
export const notifyResultsAmended = internalMutation({
  args: {
    raceId: v.id('races'),
    sessionType: sessionTypeValidator,
    amendmentNote: v.string(),
  },
  handler: async (ctx, args) => {
    const race = await ctx.db.get(args.raceId);
    if (!race) {
      return;
    }

    const now = Date.now();

    // Everyone told the original result, whichever game they played: walking
    // Top 5 predictions skipped a player who only made team-mate picks. Read
    // in full before writing, because the amended rows land in the same index
    // range this walks.
    const notifiedUserIds: Id<'users'>[] = [];
    for await (const notice of ctx.db
      .query('inAppNotifications')
      .withIndex('by_raceId_and_sessionType', (q) =>
        q.eq('raceId', args.raceId).eq('sessionType', args.sessionType),
      )) {
      if (notice.type === 'results_published') {
        notifiedUserIds.push(notice.userId);
      }
    }

    for (const userId of notifiedUserIds) {
      const points = await sessionPointsFor(
        ctx,
        userId,
        args.raceId,
        args.sessionType,
      );

      const existing = await ctx.db
        .query('inAppNotifications')
        .withIndex('by_user_type_raceId_and_sessionType', (q) =>
          q
            .eq('userId', userId)
            .eq('type', 'results_amended')
            .eq('raceId', args.raceId)
            .eq('sessionType', args.sessionType),
        )
        .first();

      if (existing) {
        await ctx.db.patch(existing._id, {
          amendmentNote: args.amendmentNote,
          points,
          readAt: undefined, // a new amendment re-surfaces the notification
          createdAt: now,
        });
      } else {
        await insertInAppNotification(ctx, {
          userId: userId,
          type: 'results_amended',
          raceId: args.raceId,
          sessionType: args.sessionType,
          raceName: race.name,
          raceSlug: race.slug,
          points,
          amendmentNote: args.amendmentNote,
          createdAt: now,
        });
      }
    }
  },
});

/** Notify all users who predicted a session that it is now locked. */
export const notifyUsersSessionLocked = internalMutation({
  args: {
    raceId: v.id('races'),
    sessionType: sessionTypeValidator,
  },
  handler: async (ctx, args) => {
    const race = await ctx.db.get(args.raceId);
    if (!race) {
      return;
    }

    const currentLock = {
      quali: race.qualiLockAt,
      sprint_quali: race.sprintQualiLockAt,
      sprint: race.sprintLockAt,
      race: race.predictionLockAt,
    }[args.sessionType];

    // Default picks go in at the lock, before the 15-minute window below so a
    // late-running lock job still applies them. Never before the lock, and
    // never for a season before DEFAULT_PICKS_FIRST_SEASON (nothing is even
    // scheduled). Idempotent, so a repeated lock job is harmless.
    if (
      race.status !== 'cancelled' &&
      currentLock &&
      currentLock <= Date.now() &&
      defaultPicksApplyTo(race.season)
    ) {
      await ctx.scheduler.runAfter(
        0,
        internal.defaultPicks.applyDefaultPicksForSession,
        { raceId: args.raceId, sessionType: args.sessionType },
      );
    }

    if (
      race.status === 'cancelled' ||
      !currentLock ||
      currentLock > Date.now() ||
      Date.now() - currentLock > 15 * 60000
    ) {
      return;
    }

    // Race and sprint only. The helper creates the empty snapshot before it
    // schedules the first action, so duplicate lock jobs cannot create two
    // self-rescheduling polling loops.
    await scheduleLiveScoring(ctx, race, args.sessionType);

    const now = Date.now();
    const notifiedUserIds: Id<'users'>[] = [];
    const existingNotificationUserIds = new Set<Id<'users'>>();

    for await (const notification of ctx.db
      .query('inAppNotifications')
      .withIndex('by_raceId_and_sessionType', (q) =>
        q.eq('raceId', args.raceId).eq('sessionType', args.sessionType),
      )) {
      if (notification.type === 'session_locked') {
        existingNotificationUserIds.add(notification.userId);
      }
    }

    for await (const prediction of ctx.db
      .query('predictions')
      .withIndex('by_race_session', (q) =>
        q.eq('raceId', args.raceId).eq('sessionType', args.sessionType),
      )) {
      // A pick written from default picks is not one the player locked in:
      // no bell and no push for it.
      if (
        !isOwnPick(prediction) ||
        existingNotificationUserIds.has(prediction.userId)
      ) {
        continue;
      }

      await insertInAppNotification(ctx, {
        userId: prediction.userId,
        type: 'session_locked',
        raceId: args.raceId,
        sessionType: args.sessionType,
        raceName: race.name,
        raceSlug: race.slug,
        createdAt: now,
      });

      notifiedUserIds.push(prediction.userId);
      existingNotificationUserIds.add(prediction.userId);
    }

    if (notifiedUserIds.length > 0) {
      await ctx.scheduler.runAfter(0, internal.push.sendPushForSessionLocked, {
        raceId: args.raceId,
        sessionType: args.sessionType,
        userIds: notifiedUserIds,
      });
    }

    // Write feed events so followees' picks are visible in the feed at lock time
    await ctx.scheduler.runAfter(
      0,
      internal.feed.writeFeedEventsForSessionLock,
      { raceId: args.raceId, sessionType: args.sessionType },
    );
  },
});

/**
 * Schedule session-locked notifications for all sessions of a race.
 * Mirrors the scheduleReminder pattern in notifications.ts.
 * Safe to call multiple times — only schedules sessions whose lock time is in the future.
 * notifyUsersSessionLocked is idempotent, so duplicate firings are harmless.
 */
export async function scheduleSessionLockNotifications(
  ctx: MutationCtx,
  race: Doc<'races'>,
): Promise<void> {
  if (race.status === 'cancelled') {
    return;
  }

  const now = Date.now();
  const sessions: Array<{
    sessionType: 'quali' | 'sprint_quali' | 'sprint' | 'race';
    lockAt: number | undefined;
  }> = [
    { sessionType: 'quali', lockAt: race.qualiLockAt },
    { sessionType: 'sprint_quali', lockAt: race.sprintQualiLockAt },
    { sessionType: 'sprint', lockAt: race.sprintLockAt },
    { sessionType: 'race', lockAt: race.predictionLockAt },
  ];

  for (const { sessionType, lockAt } of sessions) {
    if (!lockAt || lockAt <= now) {
      continue;
    }
    await ctx.scheduler.runAt(
      lockAt,
      internal.inAppNotifications.notifyUsersSessionLocked,
      { raceId: race._id, sessionType },
    );
  }
}

/** Delete all in-app notifications for a session (e.g. on result rollback). */
export const deleteNotificationsForSession = internalMutation({
  args: {
    raceId: v.id('races'),
    sessionType: sessionTypeValidator,
  },
  handler: async (ctx, args) => {
    const toDelete: Array<Id<'inAppNotifications'>> = [];
    for await (const notification of ctx.db
      .query('inAppNotifications')
      .withIndex('by_raceId_and_sessionType', (q) =>
        q.eq('raceId', args.raceId).eq('sessionType', args.sessionType),
      )) {
      toDelete.push(notification._id);
    }

    for (const id of toDelete) {
      await ctx.db.delete(id);
    }
  },
});

const BROADCAST_BATCH_SIZE = 100;

/**
 * Send a one-off announcement to every player, in batches so each transaction
 * stays small. Used for site-wide news that isn't tied to one race — e.g.
 * explaining a bulk rescore after a policy change.
 *
 * Run via:
 *   scripts/gpp.mjs run --prod inAppNotifications:broadcastAnnouncement \
 *     '{"title":"...","body":"...","linkPath":"/results-policy"}'
 */
export const broadcastAnnouncement = internalMutation({
  args: {
    title: v.string(),
    body: v.string(),
    linkPath: v.optional(v.string()),
    cursor: v.optional(v.union(v.string(), v.null())),
    sent: v.optional(v.number()),
  },
  handler: async (ctx, args): Promise<{ sent: number; done: boolean }> => {
    // Rendered as an href on every recipient's bell, so it must stay on-origin.
    const linkPath = sanitizeInternalPath(args.linkPath);
    if (args.linkPath !== undefined && linkPath === undefined) {
      throw new Error('Broadcast link must be an internal path');
    }

    const page = await ctx.db.query('users').paginate({
      numItems: BROADCAST_BATCH_SIZE,
      cursor: args.cursor ?? null,
    });

    const now = Date.now();
    let sent = args.sent ?? 0;

    for (const user of page.page) {
      // Skip accounts already queued for deletion.
      if (user.deletingAt !== undefined) {
        continue;
      }
      await insertInAppNotification(ctx, {
        userId: user._id,
        type: 'announcement',
        title: args.title,
        body: args.body,
        linkPath,
        createdAt: now,
      });
      sent += 1;
    }

    if (!page.isDone) {
      await ctx.scheduler.runAfter(
        0,
        internal.inAppNotifications.broadcastAnnouncement,
        {
          title: args.title,
          body: args.body,
          linkPath,
          cursor: page.continueCursor,
          sent,
        },
      );
    }

    return { sent, done: page.isDone };
  },
});

const LOCK_CLEANUP_BATCH_SIZE = 100;

/**
 * Drop the "picks are locked" notifications for a session once its results are
 * published. The lock notice exists to point players at their friends' picks
 * while they wait; once the result is in, the results notification supersedes
 * it and leaving both just clutters the bell.
 *
 * Delete-only and idempotent, so it is safe to run on a rescore too.
 */
export const clearSessionLockedNotifications = internalMutation({
  args: {
    raceId: v.id('races'),
    sessionType: sessionTypeValidator,
  },
  handler: async (ctx, args): Promise<{ deleted: number }> => {
    const stale: Array<Id<'inAppNotifications'>> = [];

    for await (const notification of ctx.db
      .query('inAppNotifications')
      .withIndex('by_raceId_and_sessionType', (q) =>
        q.eq('raceId', args.raceId).eq('sessionType', args.sessionType),
      )) {
      if (notification.type !== 'session_locked') {
        continue;
      }
      stale.push(notification._id);
      if (stale.length >= LOCK_CLEANUP_BATCH_SIZE) {
        break;
      }
    }

    for (const id of stale) {
      await ctx.db.delete(id);
    }

    // More than one batch's worth: continue in a fresh transaction.
    if (stale.length === LOCK_CLEANUP_BATCH_SIZE) {
      await ctx.scheduler.runAfter(
        0,
        internal.inAppNotifications.clearSessionLockedNotifications,
        args,
      );
    }

    return { deleted: stale.length };
  },
});

/**
 * One-off: clear lock notices for sessions whose results were published before
 * `clearSessionLockedNotifications` started running at publish time.
 * Dry run by default; pass `"apply": true` to delete.
 */
export const backfillClearSessionLockedNotifications = internalMutation({
  args: { season: v.number(), apply: v.optional(v.boolean()) },
  handler: async (ctx, args) => {
    const races = await ctx.db
      .query('races')
      .withIndex('by_season_round', (q) => q.eq('season', args.season))
      .take(30);

    let matched = 0;
    let deleted = 0;
    const perSession: Array<{
      race: string;
      sessionType: string;
      count: number;
    }> = [];

    for (const race of races) {
      const results = await ctx.db
        .query('results')
        .withIndex('by_race_session', (q) => q.eq('raceId', race._id))
        .take(8);

      for (const result of results) {
        let count = 0;
        for await (const notification of ctx.db
          .query('inAppNotifications')
          .withIndex('by_raceId_and_sessionType', (q) =>
            q.eq('raceId', race._id).eq('sessionType', result.sessionType),
          )) {
          if (notification.type !== 'session_locked') {
            continue;
          }
          count += 1;
          matched += 1;
          if (args.apply) {
            await ctx.db.delete(notification._id);
            deleted += 1;
          }
        }
        if (count > 0) {
          perSession.push({
            race: race.name,
            sessionType: result.sessionType,
            count,
          });
        }
      }
    }

    return { dryRun: !args.apply, matched, deleted, perSession };
  },
});

/**
 * One-off: recompute the points on every existing result notification as Top 5
 * plus team-mate picks. Idempotent (rows already right are skipped) and paged,
 * so it is safe in `migrations.config.json`, which runs on every deploy.
 */
export const backfillResultNotificationPoints = internalMutation({
  args: { cursor: v.optional(v.union(v.string(), v.null())) },
  returns: v.null(),
  handler: async (ctx, args) => {
    const page = await ctx.db
      .query('inAppNotifications')
      .paginate({ numItems: 200, cursor: args.cursor ?? null });
    for (const notification of page.page) {
      if (
        (notification.type !== 'results_published' &&
          notification.type !== 'results_amended') ||
        !notification.raceId ||
        !notification.sessionType
      ) {
        continue;
      }
      const points = await sessionPointsFor(
        ctx,
        notification.userId,
        notification.raceId,
        notification.sessionType,
      );
      if (points !== undefined && notification.points !== points) {
        await ctx.db.patch(notification._id, { points });
      }
    }
    if (!page.isDone) {
      await ctx.scheduler.runAfter(
        0,
        internal.inAppNotifications.backfillResultNotificationPoints,
        { cursor: page.continueCursor },
      );
    }
    return null;
  },
});
