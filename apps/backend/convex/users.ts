import {
  loadFamilyPlayerIds,
  loadFamilyPlayers,
  removeFromAllLeagues,
  resolvePlayer,
} from './lib/familyPlayers';
import type { SessionType } from '@grandprixpicks/shared/sessions';
import type { FunctionReference } from 'convex/server';
import { ConvexError, v } from 'convex/values';

import { internal } from './_generated/api';
import type { Doc, Id } from './_generated/dataModel';
import type { MutationCtx, QueryCtx } from './_generated/server';
import { internalMutation, mutation, query } from './_generated/server';
import {
  deriveClerkSubjectFromStoredId,
  findUserByClerkIdentity,
  getOrCreateViewer,
  getViewer,
  isAdmin,
  isValidTimeZone,
  requireAdmin,
  requireViewer,
} from './lib/auth';
import {
  computeFollowCountsForUser,
  decrementFollowerCount,
  decrementFollowingCount,
} from './lib/followCounts';
import { streamRankedLeaderboardRows } from './lib/leaderboard';
import { getReportingSeason } from './lib/season';
import {
  STANDINGS_SYNC_BATCH_SIZE,
  STANDINGS_SYNC_STEPS,
  nextStandingsSyncStep,
  normalizeStandingsSyncFields,
  syncUserToStandings,
  type StandingsSyncFields,
  type StandingsSyncStep,
} from './lib/standings';
import {
  ANONYMOUS_NAME,
  USERNAME_COOLDOWN_MS,
} from '@grandprixpicks/shared/displayName';
import {
  isObjectionableName,
  NAME_REJECTED_MESSAGE,
} from '@grandprixpicks/shared/nameFilter';
import { toPlayerColors, toUserIdentity } from './lib/userIdentity';
import {
  paintIdValidator,
  unitSystemValidator,
  wornAccessoryValidator,
} from './lib/validators';
import {
  emailReminderModePatch,
  resolvedNotificationSettings,
} from './lib/notificationChannels';

type AccountDeletionSummary = {
  follows: number;
  /** Optional: deletions already running when blocks shipped carry no count. */
  userBlocks?: number;
  supportRequests: number;
  userSeasonPasses: number;
  pushSubscriptions: number;
  processedPaddleWebhookEvents: number;
  predictions: number;
  h2hPredictions: number;
  scores: number;
  h2hScores: number;
  seasonStandings: number;
  h2hSeasonStandings: number;
  /** Optional: deletions already running when these shipped carry no count. */
  seasonPicks?: number;
  defaultPicks?: number;
  leagueMemberships: number;
  leaguesDeleted: number;
  leaguesReassigned: number;
  leagueAdminsPromoted: number;
  users: number;
};

const DELETION_BATCH_SIZE = 200;
const CLERK_SUBJECT_BACKFILL_BATCH_SIZE = 100;
const standingsSyncFieldsValidator = v.object({
  username: v.optional(v.string()),
  displayName: v.optional(v.string()),
  avatarUrl: v.optional(v.string()),
  helmetColor: v.optional(paintIdValidator),
  carColor: v.optional(paintIdValidator),
  accessory: wornAccessoryValidator,
});
const standingsSyncStepValidator = v.union(
  ...STANDINGS_SYNC_STEPS.map((step) => v.literal(step)),
);
const DELETION_STEPS = [
  'follows_as_follower',
  'follows_as_followee',
  'user_blocks_as_blocker',
  'user_blocks_as_blocked',
  'support_requests',
  'user_season_passes',
  'push_subscriptions',
  'processed_paddle_webhook_events',
  'predictions',
  'h2h_predictions',
  'scores',
  'h2h_scores',
  'season_standings',
  'h2h_season_standings',
  'season_picks',
  'default_picks',
  'user_accessories',
  'cleanup_leagues',
  'delete_user',
] as const;

type AccountDeletionStep = (typeof DELETION_STEPS)[number];

const accountDeletionSummaryValidator = v.object({
  follows: v.number(),
  userBlocks: v.optional(v.number()),
  supportRequests: v.number(),
  userSeasonPasses: v.number(),
  pushSubscriptions: v.number(),
  processedPaddleWebhookEvents: v.number(),
  predictions: v.number(),
  h2hPredictions: v.number(),
  scores: v.number(),
  h2hScores: v.number(),
  seasonStandings: v.number(),
  h2hSeasonStandings: v.number(),
  seasonPicks: v.optional(v.number()),
  defaultPicks: v.optional(v.number()),
  leagueMemberships: v.number(),
  leaguesDeleted: v.number(),
  leaguesReassigned: v.number(),
  leagueAdminsPromoted: v.number(),
  users: v.number(),
});

const accountDeletionStepValidator = v.union(
  ...DELETION_STEPS.map((step) => v.literal(step)),
);

function emptyDeletionSummary(): AccountDeletionSummary {
  return {
    follows: 0,
    userBlocks: 0,
    supportRequests: 0,
    userSeasonPasses: 0,
    pushSubscriptions: 0,
    processedPaddleWebhookEvents: 0,
    predictions: 0,
    h2hPredictions: 0,
    scores: 0,
    h2hScores: 0,
    seasonStandings: 0,
    h2hSeasonStandings: 0,
    seasonPicks: 0,
    defaultPicks: 0,
    leagueMemberships: 0,
    leaguesDeleted: 0,
    leaguesReassigned: 0,
    leagueAdminsPromoted: 0,
    users: 0,
  };
}

async function patchRows<T extends { _id: string }>(
  ctx: MutationCtx,
  rows: Array<T>,
  patch: StandingsSyncFields,
) {
  for (const row of rows) {
    await ctx.db.patch(row._id as never, patch);
  }
}

async function deleteRows<T extends { _id: string }>(
  ctx: MutationCtx,
  rows: Array<T>,
): Promise<number> {
  for (const row of rows) {
    await ctx.db.delete(row._id as never);
  }
  return rows.length;
}

async function loadLeagueMembers(ctx: MutationCtx, leagueId: Id<'leagues'>) {
  const members = [];
  for await (const member of ctx.db
    .query('leagueMembers')
    .withIndex('by_league', (q) => q.eq('leagueId', leagueId))) {
    members.push(member);
  }
  return members;
}

async function scheduleDeletionBatch(
  ctx: MutationCtx,
  args: {
    userId: Id<'users'>;
    clerkUserId: string;
    step: AccountDeletionStep;
    summary: AccountDeletionSummary;
  },
) {
  await ctx.scheduler.runAfter(
    0,
    internal.users.processUserDeletionBatch,
    args,
  );
}

async function processDeletionStep(
  ctx: MutationCtx,
  args: {
    userId: Id<'users'>;
    clerkUserId: string;
    step: AccountDeletionStep;
    summary: AccountDeletionSummary;
  },
): Promise<{
  summary: AccountDeletionSummary;
  repeatCurrentStep: boolean;
  nextStep: AccountDeletionStep | null;
}> {
  const summary = { ...args.summary };

  switch (args.step) {
    case 'follows_as_follower': {
      const rows = await ctx.db
        .query('follows')
        .withIndex('by_follower', (q) => q.eq('followerId', args.userId))
        .take(DELETION_BATCH_SIZE);
      // These edges are "deleted user follows X" — drop each X's follower count.
      for (const row of rows) {
        await decrementFollowerCount(ctx, row.followeeId);
      }
      summary.follows += await deleteRows(ctx, rows);
      return {
        summary,
        repeatCurrentStep: rows.length === DELETION_BATCH_SIZE,
        nextStep: 'follows_as_followee',
      };
    }
    case 'follows_as_followee': {
      const rows = await ctx.db
        .query('follows')
        .withIndex('by_followee', (q) => q.eq('followeeId', args.userId))
        .take(DELETION_BATCH_SIZE);
      // These edges are "X follows deleted user" — drop each X's following count.
      for (const row of rows) {
        await decrementFollowingCount(ctx, row.followerId);
      }
      summary.follows += await deleteRows(ctx, rows);
      return {
        summary,
        repeatCurrentStep: rows.length === DELETION_BATCH_SIZE,
        nextStep: 'user_blocks_as_blocker',
      };
    }
    case 'user_blocks_as_blocker': {
      const rows = await ctx.db
        .query('userBlocks')
        .withIndex('by_blocker_and_blocked', (q) =>
          q.eq('blockerId', args.userId),
        )
        .take(DELETION_BATCH_SIZE);
      summary.userBlocks =
        (summary.userBlocks ?? 0) + (await deleteRows(ctx, rows));
      return {
        summary,
        repeatCurrentStep: rows.length === DELETION_BATCH_SIZE,
        nextStep: 'user_blocks_as_blocked',
      };
    }
    case 'user_blocks_as_blocked': {
      const rows = await ctx.db
        .query('userBlocks')
        .withIndex('by_blocked', (q) => q.eq('blockedId', args.userId))
        .take(DELETION_BATCH_SIZE);
      summary.userBlocks =
        (summary.userBlocks ?? 0) + (await deleteRows(ctx, rows));
      return {
        summary,
        repeatCurrentStep: rows.length === DELETION_BATCH_SIZE,
        nextStep: 'support_requests',
      };
    }
    case 'support_requests': {
      const rows = await ctx.db
        .query('supportRequests')
        .withIndex('by_user', (q) => q.eq('userId', args.userId))
        .take(DELETION_BATCH_SIZE);
      summary.supportRequests += await deleteRows(ctx, rows);
      return {
        summary,
        repeatCurrentStep: rows.length === DELETION_BATCH_SIZE,
        nextStep: 'user_season_passes',
      };
    }
    case 'user_season_passes': {
      const rows = await ctx.db
        .query('userSeasonPasses')
        .withIndex('by_user_season', (q) => q.eq('userId', args.userId))
        .take(DELETION_BATCH_SIZE);
      summary.userSeasonPasses += await deleteRows(ctx, rows);
      return {
        summary,
        repeatCurrentStep: rows.length === DELETION_BATCH_SIZE,
        nextStep: 'push_subscriptions',
      };
    }
    case 'push_subscriptions': {
      const deliveries = await ctx.db
        .query('notificationDeliveries')
        .withIndex('by_user', (q) => q.eq('userId', args.userId))
        .take(DELETION_BATCH_SIZE);
      await deleteRows(ctx, deliveries);
      if (deliveries.length === DELETION_BATCH_SIZE) {
        return {
          summary,
          repeatCurrentStep: true,
          nextStep: 'push_subscriptions' as const,
        };
      }
      const emails = await ctx.db
        .query('notificationEmails')
        .withIndex('by_user', (q) => q.eq('userId', args.userId))
        .take(DELETION_BATCH_SIZE);
      await deleteRows(ctx, emails);
      if (emails.length === DELETION_BATCH_SIZE) {
        return {
          summary,
          repeatCurrentStep: true,
          nextStep: 'push_subscriptions' as const,
        };
      }
      const tokens = await ctx.db
        .query('expoPushTokens')
        .withIndex('by_user', (q) => q.eq('userId', args.userId))
        .take(DELETION_BATCH_SIZE);
      await deleteRows(ctx, tokens);
      if (tokens.length === DELETION_BATCH_SIZE) {
        return {
          summary,
          repeatCurrentStep: true,
          nextStep: 'push_subscriptions' as const,
        };
      }
      const rows = await ctx.db
        .query('pushSubscriptions')
        .withIndex('by_user', (q) => q.eq('userId', args.userId))
        .take(DELETION_BATCH_SIZE);
      summary.pushSubscriptions += await deleteRows(ctx, rows);
      return {
        summary,
        repeatCurrentStep: rows.length === DELETION_BATCH_SIZE,
        nextStep: 'processed_paddle_webhook_events',
      };
    }
    case 'processed_paddle_webhook_events': {
      const rows = await ctx.db
        .query('processedPaddleWebhookEvents')
        .withIndex('by_clerkUserId', (q) =>
          q.eq('clerkUserId', args.clerkUserId),
        )
        .take(DELETION_BATCH_SIZE);
      summary.processedPaddleWebhookEvents += await deleteRows(ctx, rows);
      return {
        summary,
        repeatCurrentStep: rows.length === DELETION_BATCH_SIZE,
        nextStep: 'predictions',
      };
    }
    case 'predictions': {
      const rows = await ctx.db
        .query('predictions')
        .withIndex('by_user', (q) => q.eq('userId', args.userId))
        .take(DELETION_BATCH_SIZE);
      summary.predictions += await deleteRows(ctx, rows);
      return {
        summary,
        repeatCurrentStep: rows.length === DELETION_BATCH_SIZE,
        nextStep: 'h2h_predictions',
      };
    }
    case 'h2h_predictions': {
      const rows = await ctx.db
        .query('h2hPredictions')
        .withIndex('by_user_race_session', (q) => q.eq('userId', args.userId))
        .take(DELETION_BATCH_SIZE);
      summary.h2hPredictions += await deleteRows(ctx, rows);
      return {
        summary,
        repeatCurrentStep: rows.length === DELETION_BATCH_SIZE,
        nextStep: 'scores',
      };
    }
    case 'scores': {
      const rows = await ctx.db
        .query('scores')
        .withIndex('by_user', (q) => q.eq('userId', args.userId))
        .take(DELETION_BATCH_SIZE);
      summary.scores += await deleteRows(ctx, rows);
      return {
        summary,
        repeatCurrentStep: rows.length === DELETION_BATCH_SIZE,
        nextStep: 'h2h_scores',
      };
    }
    case 'h2h_scores': {
      const rows = await ctx.db
        .query('h2hScores')
        .withIndex('by_user', (q) => q.eq('userId', args.userId))
        .take(DELETION_BATCH_SIZE);
      summary.h2hScores += await deleteRows(ctx, rows);
      return {
        summary,
        repeatCurrentStep: rows.length === DELETION_BATCH_SIZE,
        nextStep: 'season_standings',
      };
    }
    case 'season_standings': {
      const rows = await ctx.db
        .query('seasonStandings')
        .withIndex('by_user_season', (q) => q.eq('userId', args.userId))
        .take(DELETION_BATCH_SIZE);
      summary.seasonStandings += await deleteRows(ctx, rows);
      return {
        summary,
        repeatCurrentStep: rows.length === DELETION_BATCH_SIZE,
        nextStep: 'h2h_season_standings',
      };
    }
    case 'h2h_season_standings': {
      const rows = await ctx.db
        .query('h2hSeasonStandings')
        .withIndex('by_user_season', (q) => q.eq('userId', args.userId))
        .take(DELETION_BATCH_SIZE);
      summary.h2hSeasonStandings += await deleteRows(ctx, rows);
      return {
        summary,
        repeatCurrentStep: rows.length === DELETION_BATCH_SIZE,
        nextStep: 'season_picks',
      };
    }
    case 'season_picks': {
      const rows = await ctx.db
        .query('seasonPicks')
        .withIndex('by_user_season', (q) => q.eq('userId', args.userId))
        .take(DELETION_BATCH_SIZE);
      summary.seasonPicks =
        (summary.seasonPicks ?? 0) + (await deleteRows(ctx, rows));
      return {
        summary,
        repeatCurrentStep: rows.length === DELETION_BATCH_SIZE,
        nextStep: 'default_picks',
      };
    }
    case 'default_picks': {
      const rows = await ctx.db
        .query('defaultPicks')
        .withIndex('by_user_season', (q) => q.eq('userId', args.userId))
        .take(DELETION_BATCH_SIZE);
      summary.defaultPicks =
        (summary.defaultPicks ?? 0) + (await deleteRows(ctx, rows));
      return {
        summary,
        repeatCurrentStep: rows.length === DELETION_BATCH_SIZE,
        nextStep: 'user_accessories',
      };
    }
    case 'user_accessories': {
      const rows = await ctx.db
        .query('userAccessories')
        .withIndex('by_user_and_accessory', (q) => q.eq('userId', args.userId))
        .take(DELETION_BATCH_SIZE);
      await deleteRows(ctx, rows);
      return {
        summary,
        repeatCurrentStep: rows.length === DELETION_BATCH_SIZE,
        nextStep: 'cleanup_leagues',
      };
    }
    case 'cleanup_leagues': {
      await cleanupLeagueStateForDeletedUser(ctx, args.userId, summary);
      return {
        summary,
        repeatCurrentStep: false,
        nextStep: 'delete_user',
      };
    }
    case 'delete_user': {
      const user = await ctx.db.get(args.userId);
      if (user) {
        await ctx.db.delete(args.userId);
        summary.users = 1;
      }
      return {
        summary,
        repeatCurrentStep: false,
        nextStep: null,
      };
    }
  }
}

export async function startUserDeletion(
  ctx: MutationCtx,
  user: {
    _id: Id<'users'>;
    clerkUserId: string;
    deletingAt?: number;
  },
) {
  if (user.deletingAt) {
    return { scheduled: false as const, alreadyScheduled: true as const };
  }

  await ctx.db.patch(user._id, {
    deletingAt: Date.now(),
    updatedAt: Date.now(),
  });
  // An account holder's family players go with them. Out of their leagues
  // first, so the league clean-up below never hands a league to one.
  for (const player of await loadFamilyPlayers(ctx, user._id)) {
    await removeFromAllLeagues(ctx, player._id);
    await startUserDeletion(ctx, player);
  }
  await scheduleDeletionBatch(ctx, {
    userId: user._id,
    clerkUserId: user.clerkUserId,
    step: 'follows_as_follower',
    summary: emptyDeletionSummary(),
  });

  return { scheduled: true as const, alreadyScheduled: false as const };
}

async function cleanupLeagueStateForDeletedUser(
  ctx: MutationCtx,
  userId: Id<'users'>,
  summary: AccountDeletionSummary,
) {
  const now = Date.now();
  const processedLeagueIds = new Set<string>();
  const memberships = [];
  for await (const membership of ctx.db
    .query('leagueMembers')
    .withIndex('by_user', (q) => q.eq('userId', userId))) {
    memberships.push(membership);
  }

  for (const membership of memberships) {
    const league = await ctx.db.get(membership.leagueId);
    if (!league) {
      await ctx.db.delete(membership._id);
      summary.leagueMemberships += 1;
      continue;
    }

    processedLeagueIds.add(String(league._id));

    const members = await loadLeagueMembers(ctx, league._id);

    const otherMembers = members.filter((m) => m.userId !== userId);
    let adminCount = otherMembers.filter((m) => m.role === 'admin').length;

    if (membership.role === 'admin' && otherMembers.length > 0) {
      // A family player cannot run a league: promote an account holder.
      const familyIds = await loadFamilyPlayerIds(
        ctx,
        otherMembers.map((m) => m.userId),
      );
      const promotable = otherMembers.filter((m) => !familyIds.has(m.userId));
      if (adminCount === 0 && promotable.length > 0) {
        const promote = [...promotable].sort(
          (a, b) => a.joinedAt - b.joinedAt,
        )[0];
        if (promote.role !== 'admin') {
          await ctx.db.patch(promote._id, { role: 'admin' });
          summary.leagueAdminsPromoted += 1;
          adminCount += 1;
        }
      }
    }

    await ctx.db.delete(membership._id);
    summary.leagueMemberships += 1;

    const remainingMembers = await loadLeagueMembers(ctx, league._id);

    if (remainingMembers.length === 0) {
      await ctx.db.delete(league._id);
      summary.leaguesDeleted += 1;
      continue;
    }

    if (
      league.createdBy === userId ||
      !remainingMembers.some((m) => m.userId === league.createdBy)
    ) {
      const replacement =
        remainingMembers.find((m) => m.role === 'admin') ?? remainingMembers[0];
      if (replacement.userId !== league.createdBy) {
        await ctx.db.patch(league._id, {
          createdBy: replacement.userId,
          memberCount: remainingMembers.length,
          adminCount,
          updatedAt: now,
        });
        summary.leaguesReassigned += 1;
      } else {
        await ctx.db.patch(league._id, {
          memberCount: remainingMembers.length,
          adminCount,
          updatedAt: now,
        });
      }
    } else {
      await ctx.db.patch(league._id, {
        memberCount: remainingMembers.length,
        adminCount,
        updatedAt: now,
      });
    }
  }

  // Handle leagues created by this user where they are no longer a member.
  for await (const league of ctx.db
    .query('leagues')
    .withIndex('by_createdBy', (q) => q.eq('createdBy', userId))) {
    if (processedLeagueIds.has(String(league._id))) {
      continue;
    }

    const members = await loadLeagueMembers(ctx, league._id);

    if (members.length === 0) {
      await ctx.db.delete(league._id);
      summary.leaguesDeleted += 1;
      continue;
    }

    const replacement = members.find((m) => m.role === 'admin') ?? members[0];
    const adminCount = members.filter((m) => m.role === 'admin').length;
    if (replacement.userId !== league.createdBy) {
      await ctx.db.patch(league._id, {
        createdBy: replacement.userId,
        memberCount: members.length,
        adminCount,
        updatedAt: now,
      });
      summary.leaguesReassigned += 1;
    } else {
      await ctx.db.patch(league._id, {
        memberCount: members.length,
        adminCount,
        updatedAt: now,
      });
    }
  }
}

export const processUserDeletionBatch = internalMutation({
  args: {
    userId: v.id('users'),
    clerkUserId: v.string(),
    step: accountDeletionStepValidator,
    summary: accountDeletionSummaryValidator,
  },
  handler: async (ctx, args) => {
    const result = await processDeletionStep(ctx, args);
    const nextStep = result.repeatCurrentStep ? args.step : result.nextStep;

    if (nextStep) {
      await scheduleDeletionBatch(ctx, {
        userId: args.userId,
        clerkUserId: args.clerkUserId,
        step: nextStep,
        summary: result.summary,
      });
      return {
        completed: false as const,
        scheduledStep: nextStep,
        summary: result.summary,
      };
    }

    return {
      completed: true as const,
      scheduledStep: null,
      summary: result.summary,
    };
  },
});

/**
 * The body of {@link me}, callable from another query. Shared with
 * `home.getDashboardPageData` for the reason given on `loadCurrentWeekend`.
 */
export async function loadMe(ctx: QueryCtx) {
  {
    const viewer = await getViewer(ctx);
    if (!viewer) {
      return null;
    }

    return {
      _id: viewer._id,
      username: viewer.username,
      displayName: viewer.displayName,
      email: viewer.email,
      avatarUrl: viewer.avatarUrl,
      ...toPlayerColors(viewer),
      usernameChangedAt: viewer.usernameChangedAt,
      ...resolvedNotificationSettings(viewer),
      timezone: viewer.timezone,
      locale: viewer.locale,
      units: viewer.units,
      isAdmin: viewer.isAdmin ?? false,
    };
  }
}

export const me = query({
  args: {},
  handler: async (ctx) => await loadMe(ctx),
});

/**
 * How long after an account row is created a load still counts as the signup.
 *
 * The stamp alone would report every existing player as a new signup the first
 * time they loaded the app after this shipped, and a backfill would only move
 * that problem to whoever signed up while it ran. Age answers it without
 * either: an account minutes old is the person who just registered, an account
 * from June is not, and both end up stamped so neither is asked twice.
 *
 * An hour is far longer than sign-up to first load, deliberately: the cost of
 * a window too wide is nothing, and the cost of one too narrow is a missing
 * registration.
 */
const SIGNUP_REPORT_WINDOW_MS = 60 * 60 * 1000;

/**
 * Stamp the account as counted, and say whether this was the registration.
 *
 * Returns true at most once per account, which is what makes it usable as a
 * funnel step: the client fires the event on the answer, and a reload, a
 * second tab or a new device cannot fire it again.
 */
export async function markSignupReported(
  ctx: { db: Pick<MutationCtx['db'], 'patch'> },
  viewer: Pick<Doc<'users'>, '_id' | 'createdAt' | 'signupReportedAt'>,
  now: number,
): Promise<boolean> {
  if (viewer.signupReportedAt !== undefined) {
    return false;
  }
  await ctx.db.patch(viewer._id, { signupReportedAt: now });
  return now - viewer.createdAt < SIGNUP_REPORT_WINDOW_MS;
}

/**
 * Sync the current user's profile from Clerk identity claims.
 *
 * Also answers whether this load is the account's registration. Both apps run
 * this once a signed-in session reaches Convex, which makes it the one place
 * that sees a new account without having to guess from `auth_completed`, an
 * event a returning player fires every time they sign in.
 *
 * It is also what creates the account row: queries cannot write, so until
 * this runs a new account reads as signed out everywhere.
 */
export const syncProfile = mutation({
  args: {
    timezone: v.optional(v.string()),
    locale: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const viewer = await getOrCreateViewer(ctx, {
      timezone: args.timezone,
      locale: args.locale,
    });
    if (!viewer) {
      return { isNewSignup: false };
    }
    return {
      isNewSignup: await markSignupReported(ctx, viewer, Date.now()),
    };
  },
});

export const amIAdmin = query({
  args: {},
  handler: async (ctx) => {
    const viewer = await getViewer(ctx);
    return isAdmin(viewer);
  },
});

type ProgressByUser = Map<
  string,
  {
    sessions: Set<SessionType>;
    latestSubmittedAt: number;
  }
>;

function requiredSessionsForRace(hasSprint: boolean): Array<SessionType> {
  return hasSprint
    ? ['sprint_quali', 'sprint', 'quali', 'race']
    : ['quali', 'race'];
}

type AdminStatusUser = {
  _id: string;
  username?: string;
  displayName?: string;
  email?: string;
};

export function buildAdminPredictionStatus(params: {
  users: Array<AdminStatusUser>;
  requiredSessions: Array<SessionType>;
  top5ByUser: ProgressByUser;
  h2hByUser: ProgressByUser;
}) {
  const users = params.users
    .map((u) => {
      const top5 = params.top5ByUser.get(u._id);
      const h2h = params.h2hByUser.get(u._id);
      const completedSessions = top5?.sessions.size ?? 0;
      const h2hCompletedSessions = h2h?.sessions.size ?? 0;
      const requiredSessionCount = params.requiredSessions.length;
      const hasStarted = completedSessions > 0;
      const hasCompleted = completedSessions === requiredSessionCount;
      const h2hHasStarted = h2hCompletedSessions > 0;
      const h2hHasCompleted = h2hCompletedSessions === requiredSessionCount;
      return {
        userId: u._id,
        username: u.username ?? null,
        displayName: u.displayName ?? null,
        email: u.email ?? null,
        completedSessions,
        requiredSessionCount,
        hasStarted,
        hasCompleted,
        latestSubmittedAt: top5?.latestSubmittedAt ?? null,
        h2hCompletedSessions,
        h2hHasStarted,
        h2hHasCompleted,
        h2hLatestSubmittedAt: h2h?.latestSubmittedAt ?? null,
      };
    })
    .sort((a, b) => {
      if (a.hasCompleted !== b.hasCompleted) {
        return a.hasCompleted ? -1 : 1;
      }
      if (a.completedSessions !== b.completedSessions) {
        return b.completedSessions - a.completedSessions;
      }
      const aLabel = (
        a.displayName ??
        a.username ??
        a.email ??
        ''
      ).toLowerCase();
      const bLabel = (
        b.displayName ??
        b.username ??
        b.email ??
        ''
      ).toLowerCase();
      return aLabel.localeCompare(bLabel);
    });

  const totalUsers = users.length;
  const usersStarted = users.filter((u) => u.hasStarted).length;
  const usersCompleted = users.filter((u) => u.hasCompleted).length;
  const h2hUsersStarted = users.filter((u) => u.h2hHasStarted).length;
  const h2hUsersCompleted = users.filter((u) => u.h2hHasCompleted).length;

  return {
    users,
    totals: {
      totalUsers,
      usersStarted,
      usersCompleted,
      usersPending: totalUsers - usersCompleted,
      h2hUsersStarted,
      h2hUsersCompleted,
      h2hUsersPending: totalUsers - h2hUsersCompleted,
    },
  };
}

export const adminPredictionStatusForRace = query({
  args: { raceId: v.id('races') },
  handler: async (ctx, args) => {
    const viewer = await getViewer(ctx);
    requireAdmin(viewer);

    const race = await ctx.db.get(args.raceId);
    if (!race) {
      throw new Error('Race not found');
    }

    const requiredSessions = requiredSessionsForRace(race.hasSprint ?? false);

    const top5ByUser: ProgressByUser = new Map();
    const h2hByUser: ProgressByUser = new Map();

    for (const sessionType of requiredSessions) {
      for await (const row of ctx.db
        .query('predictions')
        .withIndex('by_race_session', (q) =>
          q.eq('raceId', race._id).eq('sessionType', sessionType),
        )) {
        const key = row.userId as string;
        const existing = top5ByUser.get(key) ?? {
          sessions: new Set<SessionType>(),
          latestSubmittedAt: 0,
        };
        existing.sessions.add(sessionType);
        existing.latestSubmittedAt = Math.max(
          existing.latestSubmittedAt,
          row.updatedAt,
        );
        top5ByUser.set(key, existing);
      }
    }

    for (const sessionType of requiredSessions) {
      for await (const row of ctx.db
        .query('h2hPredictions')
        .withIndex('by_race_session', (q) =>
          q.eq('raceId', race._id).eq('sessionType', sessionType),
        )) {
        const key = row.userId as string;
        const existing = h2hByUser.get(key) ?? {
          sessions: new Set<SessionType>(),
          latestSubmittedAt: 0,
        };
        existing.sessions.add(sessionType);
        existing.latestSubmittedAt = Math.max(
          existing.latestSubmittedAt,
          row.updatedAt,
        );
        h2hByUser.set(key, existing);
      }
    }

    const users = [];
    for await (const user of ctx.db.query('users')) {
      users.push({
        _id: user._id as string,
        username: user.username,
        displayName: user.displayName,
        email: user.email,
      });
    }

    const status = buildAdminPredictionStatus({
      users,
      requiredSessions,
      top5ByUser,
      h2hByUser,
    });

    return {
      race: {
        _id: race._id,
        name: race.name,
        round: race.round,
        hasSprint: race.hasSprint ?? false,
      },
      requiredSessions,
      totals: status.totals,
      users: status.users,
    };
  },
});

export const getProfileByUsername = query({
  args: { username: v.string() },
  handler: async (ctx, args) => {
    const viewer = await getViewer(ctx);

    const user = await ctx.db
      .query('users')
      .withIndex('by_username', (q) => q.eq('username', args.username))
      .unique();

    if (!user) {
      return null;
    }

    const blockedByViewer =
      viewer && viewer._id !== user._id
        ? (await ctx.db
            .query('userBlocks')
            .withIndex('by_blocker_and_blocked', (q) =>
              q.eq('blockerId', viewer._id).eq('blockedId', user._id),
            )
            .unique()) !== null
        : false;

    return {
      _id: user._id,
      ...toUserIdentity(user),
      isOwner: viewer ? user._id === viewer._id : false,
      blockedByViewer,
    };
  },
});

/**
 * Count how many of a user's predicted weekends are visible to a given viewer.
 *
 * Only weekends whose race has already left `upcoming` (locked or finished) are
 * publicly countable — counting a still-`upcoming` (unlocked) weekend would leak
 * that the user has submitted picks before the session locks, i.e. pre-lock
 * competitive intelligence. Owners viewing their own stats see every weekend.
 */
export function countVisibleWeekends(
  raceStatuses: string[],
  isOwner: boolean,
): number {
  if (isOwner) {
    return raceStatuses.length;
  }
  return raceStatuses.filter((status) => status !== 'upcoming').length;
}

/** Load the statuses of every race a user has predicted, then apply visibility. */
async function countPredictedWeekends(
  ctx: QueryCtx,
  userId: Id<'users'>,
  isOwner: boolean,
): Promise<number> {
  const weekendRaceIds = new Set<Id<'races'>>();
  for await (const prediction of ctx.db
    .query('predictions')
    .withIndex('by_user', (q) => q.eq('userId', userId))) {
    weekendRaceIds.add(prediction.raceId);
  }

  const raceStatuses: string[] = [];
  for (const raceId of weekendRaceIds) {
    const race = await ctx.db.get(raceId);
    if (race) {
      raceStatuses.push(race.status);
    }
  }
  return countVisibleWeekends(raceStatuses, isOwner);
}

export const getUserStats = query({
  args: { userId: v.id('users') },
  handler: async (ctx, args) => {
    const viewer = await getViewer(ctx);
    const isOwner = viewer?._id === args.userId;

    // Count unique race weekends with predictions. Non-owners only see
    // locked/finished weekends to avoid leaking pre-lock participation.
    const weekendCount = await countPredictedWeekends(
      ctx,
      args.userId,
      isOwner,
    );

    // Read from materialized standings instead of full table scans
    const season = await getReportingSeason(ctx);

    // Top 5 rank from seasonStandings
    const userStanding = await ctx.db
      .query('seasonStandings')
      .withIndex('by_user_season', (q) =>
        q.eq('userId', args.userId).eq('season', season),
      )
      .unique();

    const totalPoints = userStanding?.totalPoints ?? 0;
    const scoredWeekends = userStanding?.raceCount ?? 0;

    const seasonRanked = await streamRankedLeaderboardRows(
      ctx.db
        .query('seasonStandings')
        .withIndex('by_season_points', (q) => q.eq('season', season))
        .order('desc'),
      { offset: 0, limit: 1, viewerId: args.userId },
    );
    const seasonRank = seasonRanked.viewerRank;
    const totalPlayers = seasonRanked.totalCount;

    // H2H rank from h2hSeasonStandings
    const h2hRanked = await streamRankedLeaderboardRows(
      ctx.db
        .query('h2hSeasonStandings')
        .withIndex('by_season_points', (q) => q.eq('season', season))
        .order('desc'),
      { offset: 0, limit: 1, viewerId: args.userId },
    );
    const h2hSeasonRank = h2hRanked.viewerRank;
    const h2hTotalPlayers = h2hRanked.totalCount;

    return {
      totalPoints,
      weekendCount,
      scoredWeekends,
      seasonRank,
      totalPlayers,
      h2hSeasonRank,
      h2hTotalPlayers,
    };
  },
});

export const updateNotificationSettings = mutation({
  args: {
    emailPredictionReminders: v.optional(v.boolean()),
    emailResults: v.optional(v.boolean()),
    pushNews: v.optional(v.boolean()),
    newsPushPreference: v.optional(
      v.union(v.literal('off'), v.literal('pick_related'), v.literal('all')),
    ),
    notificationQuietHours: v.optional(v.boolean()),
    preferPushReminders: v.optional(v.boolean()),
    pushPredictionReminders: v.optional(v.boolean()),
    pushPredictionLockReminders: v.optional(v.boolean()),
    pushResults: v.optional(v.boolean()),
    pushSessionLocked: v.optional(v.boolean()),
    emailSeasonUpdates: v.optional(v.boolean()),
    pushSeasonUpdates: v.optional(v.boolean()),
    // The settings screens' one reminder-email choice. Installed app builds
    // still send emailPredictionReminders + preferPushReminders, so both stay.
    emailReminderMode: v.optional(
      v.union(v.literal('when_no_push'), v.literal('always'), v.literal('off')),
    ),
  },
  handler: async (ctx, { emailReminderMode, pushNews, ...args }) => {
    const viewer = requireViewer(await getOrCreateViewer(ctx));
    await ctx.db.patch(viewer._id, {
      ...args,
      ...(emailReminderMode === undefined
        ? {}
        : emailReminderModePatch(emailReminderMode)),
      // Installed app builds from before news categories send `pushNews`.
      ...(args.newsPushPreference === undefined && pushNews !== undefined
        ? {
            newsPushPreference: pushNews
              ? ('pick_related' as const)
              : ('off' as const),
          }
        : {}),
      updatedAt: Date.now(),
    });
  },
});

export const updateRegionalSettings = mutation({
  args: {
    timezone: v.optional(v.union(v.string(), v.null())),
    locale: v.optional(v.union(v.string(), v.null())),
    /** A unit system, or null to go back to the detected default. */
    units: v.optional(v.union(unitSystemValidator, v.null())),
  },
  handler: async (ctx, args) => {
    const viewer = requireViewer(await getOrCreateViewer(ctx));
    const patch: Record<string, unknown> = { updatedAt: Date.now() };
    if (args.timezone !== undefined) {
      if (args.timezone === null) {
        patch.timezone = undefined; // Clear to use browser default
      } else {
        if (!isValidTimeZone(args.timezone)) {
          throw new Error(`Invalid timezone: ${args.timezone}`);
        }
        patch.timezone = args.timezone;
      }
    }
    if (args.locale !== undefined) {
      if (args.locale === null) {
        patch.locale = undefined; // Clear to use browser default
      } else {
        try {
          new Intl.DateTimeFormat(args.locale);
        } catch {
          throw new Error(`Invalid locale: ${args.locale}`);
        }
        patch.locale = args.locale;
      }
    }
    if (args.units !== undefined) {
      patch.units = args.units ?? undefined;
    }
    await ctx.db.patch(viewer._id, patch);
  },
});

/** Combined profile + stats data for OG image generation (avoids two round-trips). */
export const getProfileOgData = query({
  args: { username: v.string() },
  handler: async (ctx, args) => {
    const user = await ctx.db
      .query('users')
      .withIndex('by_username', (q) => q.eq('username', args.username))
      .unique();

    if (!user) {
      return null;
    }

    const season = await getReportingSeason(ctx);

    // OG cards are fully public, so only count locked/finished weekends to
    // avoid leaking pre-lock participation for the open weekend.
    const weekendCount = await countPredictedWeekends(ctx, user._id, false);

    // Get season standing
    const userStanding = await ctx.db
      .query('seasonStandings')
      .withIndex('by_user_season', (q) =>
        q.eq('userId', user._id).eq('season', season),
      )
      .unique();

    const totalPoints = userStanding?.totalPoints ?? 0;

    // Compute rank
    const ranked = await streamRankedLeaderboardRows(
      ctx.db
        .query('seasonStandings')
        .withIndex('by_season_points', (q) => q.eq('season', season))
        .order('desc'),
      { offset: 0, limit: 1, viewerId: user._id },
    );
    const seasonRank = ranked.viewerRank;

    return {
      displayName: user.displayName ?? user.username ?? ANONYMOUS_NAME,
      username: user.username ?? 'anonymous',
      avatarUrl: user.avatarUrl,
      ...toPlayerColors(user),
      totalPoints,
      seasonRank,
      totalPlayers: ranked.totalCount,
      weekendCount,
    };
  },
});

const USERNAME_REGEX = /^[a-z0-9_-]+$/;

export const updateProfile = mutation({
  args: {
    displayName: v.optional(v.string()),
    username: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const viewer = requireViewer(await getOrCreateViewer(ctx));
    const now = Date.now();

    const patch: Record<string, unknown> = { updatedAt: now };

    // Validate display name
    if (args.displayName !== undefined) {
      const trimmed = args.displayName.trim();
      if (trimmed.length < 1 || trimmed.length > 50) {
        throw new Error('Display name must be between 1 and 50 characters');
      }
      if (isObjectionableName(trimmed)) {
        throw new ConvexError(NAME_REJECTED_MESSAGE);
      }
      patch.displayName = trimmed;
    }

    // Validate and update username
    if (args.username !== undefined) {
      const trimmed = args.username.trim().toLowerCase();

      if (trimmed !== viewer.username) {
        if (trimmed.length < 3 || trimmed.length > 30) {
          throw new ConvexError('Username must be between 3 and 30 characters');
        }
        if (!USERNAME_REGEX.test(trimmed)) {
          throw new ConvexError(
            'Username can only contain lowercase letters, numbers, underscores, and hyphens',
          );
        }
        if (isObjectionableName(trimmed)) {
          throw new ConvexError(NAME_REJECTED_MESSAGE);
        }

        // 90-day cooldown
        if (viewer.usernameChangedAt) {
          const elapsed = now - viewer.usernameChangedAt;
          if (elapsed < USERNAME_COOLDOWN_MS) {
            const nextDate = new Date(
              viewer.usernameChangedAt + USERNAME_COOLDOWN_MS,
            );
            throw new ConvexError(
              `You can change your username again on ${nextDate.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}`,
            );
          }
        }

        // Uniqueness check
        const existing = await ctx.db
          .query('users')
          .withIndex('by_username', (q) => q.eq('username', trimmed))
          .unique();
        if (existing && existing._id !== viewer._id) {
          throw new ConvexError('That username is taken. Try another.');
        }

        patch.username = trimmed;
        // Choosing a first username is not a change: sign-up no longer asks
        // for one (2026-11-19), so the first is picked after the first save,
        // and starting the 90-day lock there would strand a typo.
        if (viewer.username) {
          patch.usernameChangedAt = now;
        }
      }
    }

    await ctx.db.patch(viewer._id, patch);

    // Sync denormalized fields to standings if username or displayName changed
    const standingsSync: Record<string, string | undefined> = {};
    if (patch.username) {
      standingsSync.username = patch.username as string;
    }
    if (patch.displayName) {
      standingsSync.displayName = patch.displayName as string;
    }
    if (Object.keys(standingsSync).length > 0) {
      await syncUserToStandings(ctx, viewer._id, standingsSync);
    }

    return { success: true };
  },
});

/**
 * Set the helmet and car colours of the viewer, or of a family player they
 * manage when `playerId` names one.
 */
export const setMyCarColors = mutation({
  args: {
    helmetColor: paintIdValidator,
    carColor: paintIdValidator,
    playerId: v.optional(v.id('users')),
  },
  returns: v.null(),
  handler: async (ctx, { helmetColor, carColor, playerId }) => {
    const viewer = requireViewer(await getOrCreateViewer(ctx));
    const player = await resolvePlayer(ctx, viewer, playerId);
    if (player.helmetColor === helmetColor && player.carColor === carColor) {
      return null;
    }
    await ctx.db.patch(player._id, {
      helmetColor,
      carColor,
      updatedAt: Date.now(),
    });
    await syncUserToStandings(ctx, player._id, { helmetColor, carColor });
    return null;
  },
});

export const syncUserToStandingsBatch = internalMutation({
  args: {
    userId: v.id('users'),
    fields: standingsSyncFieldsValidator,
    step: standingsSyncStepValidator,
    cursor: v.union(v.string(), v.null()),
  },
  handler: async (ctx, args) => {
    const fields = normalizeStandingsSyncFields(args.fields);
    if (Object.keys(fields).length === 0) {
      return {
        done: true,
        step: args.step,
        patched: 0,
      };
    }

    // Trying a few colours in a row queues several syncs, which may not run in
    // order. Writing the current colours means the last to run is still right.
    if (
      fields.helmetColor !== undefined ||
      fields.carColor !== undefined ||
      fields.accessory !== undefined
    ) {
      const user = await ctx.db.get(args.userId);
      Object.assign(fields, normalizeStandingsSyncFields(toPlayerColors(user)));
    }

    const paginationOpts = {
      numItems: STANDINGS_SYNC_BATCH_SIZE,
      cursor: args.cursor,
    };
    let patched = 0;

    switch (args.step) {
      case 'season_standings': {
        const page = await ctx.db
          .query('seasonStandings')
          .withIndex('by_user_season', (q) => q.eq('userId', args.userId))
          .paginate(paginationOpts);
        patched = page.page.length;
        await patchRows(ctx, page.page, fields);

        if (!page.isDone) {
          await ctx.scheduler.runAfter(
            0,
            internal.users.syncUserToStandingsBatch,
            {
              userId: args.userId,
              fields,
              step: args.step,
              cursor: page.continueCursor,
            },
          );
          return { done: false, step: args.step, patched: page.page.length };
        }
        break;
      }
      case 'h2h_season_standings': {
        const page = await ctx.db
          .query('h2hSeasonStandings')
          .withIndex('by_user_season', (q) => q.eq('userId', args.userId))
          .paginate(paginationOpts);
        patched = page.page.length;
        await patchRows(ctx, page.page, fields);

        if (!page.isDone) {
          await ctx.scheduler.runAfter(
            0,
            internal.users.syncUserToStandingsBatch,
            {
              userId: args.userId,
              fields,
              step: args.step,
              cursor: page.continueCursor,
            },
          );
          return { done: false, step: args.step, patched: page.page.length };
        }
        break;
      }
      case 'scores': {
        const page = await ctx.db
          .query('scores')
          .withIndex('by_user', (q) => q.eq('userId', args.userId))
          .paginate(paginationOpts);
        patched = page.page.length;
        await patchRows(ctx, page.page, fields);

        if (!page.isDone) {
          await ctx.scheduler.runAfter(
            0,
            internal.users.syncUserToStandingsBatch,
            {
              userId: args.userId,
              fields,
              step: args.step,
              cursor: page.continueCursor,
            },
          );
          return { done: false, step: args.step, patched: page.page.length };
        }
        break;
      }
      default: {
        const exhaustiveCheck: never = args.step;
        return exhaustiveCheck;
      }
    }

    const nextStep = nextStandingsSyncStep(args.step as StandingsSyncStep);
    if (nextStep) {
      await ctx.scheduler.runAfter(0, internal.users.syncUserToStandingsBatch, {
        userId: args.userId,
        fields,
        step: nextStep,
        cursor: null,
      });
    }

    return {
      done: nextStep === null,
      step: args.step,
      patched,
      nextStep,
    };
  },
});

export const deleteUserFromClerkWebhook = mutation({
  args: {
    webhookKey: v.string(),
    clerkUserId: v.string(),
    clerkSubject: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const expectedWebhookKey = process.env.CLERK_CONVEX_WEBHOOK_KEY;
    if (!expectedWebhookKey) {
      throw new Error('Missing CLERK_CONVEX_WEBHOOK_KEY');
    }
    if (args.webhookKey !== expectedWebhookKey) {
      throw new Error('Unauthorized webhook caller');
    }

    const user = await findUserByClerkIdentity(ctx, {
      tokenIdentifier: args.clerkUserId,
      subject: args.clerkSubject,
    });

    if (!user) {
      return { handled: false as const, reason: 'user_not_found' as const };
    }

    const scheduled = await startUserDeletion(ctx, {
      _id: user._id,
      clerkUserId: user.clerkUserId,
      deletingAt: user.deletingAt,
    });

    return {
      handled: true as const,
      userId: user._id,
      scheduled,
    };
  },
});

export const deleteUserFromClerkWebhookInternal = internalMutation({
  args: {
    clerkUserId: v.string(),
    clerkSubject: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await findUserByClerkIdentity(ctx, {
      tokenIdentifier: args.clerkUserId,
      subject: args.clerkSubject,
    });

    if (!user) {
      return { handled: false as const, reason: 'user_not_found' as const };
    }

    const scheduled = await startUserDeletion(ctx, {
      _id: user._id,
      clerkUserId: user.clerkUserId,
      deletingAt: user.deletingAt,
    });

    return {
      handled: true as const,
      userId: user._id,
      scheduled,
    };
  },
});

/**
 * Migration: backfill users.clerkSubject from the existing stored Clerk identifier.
 * Safe to re-run; it only patches rows where the derived subject is missing or stale.
 */
export const backfillClerkSubjects = internalMutation({
  args: {
    startAfter: v.optional(v.string()),
    updated: v.optional(v.number()),
    scanned: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const usersQuery = args.startAfter
      ? ctx.db
          .query('users')
          .withIndex('by_clerkUserId', (q) =>
            q.gt('clerkUserId', args.startAfter!),
          )
      : ctx.db.query('users').withIndex('by_clerkUserId');

    const users = await usersQuery.take(CLERK_SUBJECT_BACKFILL_BATCH_SIZE);
    let updated = args.updated ?? 0;
    let scanned = args.scanned ?? 0;

    for (const user of users) {
      scanned += 1;
      const clerkSubject = deriveClerkSubjectFromStoredId(user.clerkUserId);
      if (user.clerkSubject === clerkSubject) {
        continue;
      }

      await ctx.db.patch(user._id, {
        clerkSubject,
        updatedAt: Date.now(),
      });
      updated += 1;
    }

    const lastUser = users[users.length - 1];
    if (lastUser && users.length === CLERK_SUBJECT_BACKFILL_BATCH_SIZE) {
      await ctx.scheduler.runAfter(
        0,
        'users:backfillClerkSubjects' as unknown as FunctionReference<'mutation'>,
        {
          startAfter: lastUser.clerkUserId,
          updated,
          scanned,
        },
      );
    }

    return {
      updated,
      scanned,
      done: users.length < CLERK_SUBJECT_BACKFILL_BATCH_SIZE,
      nextStartAfter:
        users.length === CLERK_SUBJECT_BACKFILL_BATCH_SIZE
          ? lastUser?.clerkUserId
          : null,
    };
  },
});

// Recomputing counts hydrates each follow edge's counterpart, so keep the batch
// smaller than the clerk-subject backfill to stay within transaction limits.
const FOLLOW_COUNT_BACKFILL_BATCH_SIZE = 25;

/**
 * Backfill denormalized follower/following counts on users from the follows
 * edges (see lib/followCounts.ts). Idempotent — only patches when the stored
 * count differs — and batched + self-scheduling to stay within limits.
 */
export const backfillFollowCounts = internalMutation({
  args: {
    startAfter: v.optional(v.string()),
    updated: v.optional(v.number()),
    scanned: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const usersQuery = args.startAfter
      ? ctx.db
          .query('users')
          .withIndex('by_clerkUserId', (q) =>
            q.gt('clerkUserId', args.startAfter!),
          )
      : ctx.db.query('users').withIndex('by_clerkUserId');

    const users = await usersQuery.take(FOLLOW_COUNT_BACKFILL_BATCH_SIZE);
    let updated = args.updated ?? 0;
    let scanned = args.scanned ?? 0;

    for (const user of users) {
      scanned += 1;
      const { followerCount, followingCount } =
        await computeFollowCountsForUser(ctx, user._id);
      if (
        (user.followerCount ?? 0) === followerCount &&
        (user.followingCount ?? 0) === followingCount
      ) {
        continue;
      }
      await ctx.db.patch(user._id, {
        followerCount,
        followingCount,
        updatedAt: Date.now(),
      });
      updated += 1;
    }

    const lastUser = users[users.length - 1];
    if (lastUser && users.length === FOLLOW_COUNT_BACKFILL_BATCH_SIZE) {
      await ctx.scheduler.runAfter(
        0,
        'users:backfillFollowCounts' as unknown as FunctionReference<'mutation'>,
        {
          startAfter: lastUser.clerkUserId,
          updated,
          scanned,
        },
      );
    }

    return {
      updated,
      scanned,
      done: users.length < FOLLOW_COUNT_BACKFILL_BATCH_SIZE,
      nextStartAfter:
        users.length === FOLLOW_COUNT_BACKFILL_BATCH_SIZE
          ? lastUser?.clerkUserId
          : null,
    };
  },
});
