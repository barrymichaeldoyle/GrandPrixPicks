import { isFamilyPlayer } from './lib/familyPlayers';
import { ConvexError, v } from 'convex/values';

import type { Doc, Id } from './_generated/dataModel';
import { mutation, query } from './_generated/server';
import { createNewFollowerNotification } from './inAppNotifications';
import { getViewer, requireViewer } from './lib/auth';
import { applyFollowEdgeDelta } from './lib/followCounts';
import {
  getDefaultLeaderboardSeason,
  loadCombinedSeasonRows,
} from './leaderboards';
import { getHiddenUserIds, isBlockedEitherWay } from './moderation';
import { toPlayerColors, toUserIdentity } from './lib/userIdentity';

// The app currently treats follow relationships as a capped social graph rather than
// an infinite feed substrate. Keep the hard limit aligned with read-side bounds.
const MAX_FOLLOWS_PER_USER = 5000;
const MAX_SUGGESTED_FOLLOWS = 6;
const MAX_SUGGESTION_SOURCE_LEAGUES = 25;

/**
 * Social proof bounds for {@link getSuggestedLeagueMembersToFollow}.
 *
 * Working out "people you follow who also follow them" costs one index scan per
 * candidate, and a league can have thousands of members, so it is only computed
 * for the strongest shared-league candidates. A candidate below that cut cannot
 * be promoted by mutuals alone — a deliberate ceiling on work per dashboard
 * load, not an oversight.
 */
const MAX_MUTUAL_CANDIDATES = 12;
/** Followers scanned per candidate. Beyond this the count under-reports, which
 *  is the safe direction: we never name someone who is not a mutual. */
const MAX_MUTUAL_FOLLOWER_SCAN = 500;
/** Named in the UI before it collapses to "and N others". */
const MAX_MUTUAL_NAMES = 3;

async function getExistingUsersForFollows(
  ctx: Parameters<typeof getViewer>[0],
  userIds: Id<'users'>[],
): Promise<Array<Doc<'users'>>> {
  const users = await Promise.all(userIds.map((userId) => ctx.db.get(userId)));
  return users.filter((user): user is Doc<'users'> => user != null);
}

/**
 * The game around each person on a follow list: their place on the default
 * season board (`P3 · 147 pts`, the same combined board and wording as
 * players-near-you) and whether they follow the viewer back.
 *
 * Someone with no scored session this season has no rank, so neither field is
 * set and the row shows only who they are.
 */
async function withFollowListContext(
  ctx: Parameters<typeof getViewer>[0],
  viewerId: Id<'users'>,
  users: Array<Doc<'users'>>,
) {
  const season = await getDefaultLeaderboardSeason(ctx);
  const [ranked, viewerFollowers] = await Promise.all([
    loadCombinedSeasonRows(ctx, { season }),
    ctx.db
      .query('follows')
      .withIndex('by_followee', (q) => q.eq('followeeId', viewerId))
      .take(MAX_FOLLOWS_PER_USER),
  ]);
  const standingByUser = new Map(ranked.map((row) => [row.userId, row]));
  const followsViewer = new Set(viewerFollowers.map((f) => f.followerId));

  return users.map((u) => {
    const standing = standingByUser.get(u._id);
    return {
      _id: u._id,
      ...toUserIdentity(u),
      seasonRank: standing?.rank,
      seasonPoints: standing
        ? standing.top5Points + standing.h2hPoints
        : undefined,
      followsViewer: u._id !== viewerId && followsViewer.has(u._id),
    };
  });
}

/**
 * The people the viewer already follows who also follow this candidate — the
 * "followed by Lando and 2 others" line on the dashboard.
 *
 * Exported for tests: the ordering and de-duplication here decide whose name
 * appears, and a follow table can legitimately hold the same follower twice
 * across a botched write.
 */
export function intersectMutualFollowers(
  candidateFollowerIds: Id<'users'>[],
  viewerFolloweeIds: Set<Id<'users'>>,
): Id<'users'>[] {
  const seen = new Set<Id<'users'>>();
  return candidateFollowerIds.filter((followerId) => {
    if (!viewerFolloweeIds.has(followerId) || seen.has(followerId)) {
      return false;
    }
    seen.add(followerId);
    return true;
  });
}

/**
 * Final suggestion order: mutual followers first, then shared leagues, then
 * name so the card is stable between loads rather than reshuffling on every
 * subscription tick.
 */
export function rankSuggestionsByMutuals<
  T extends {
    mutualFollowerCount: number;
    sharedLeagueCount: number;
    displayName: string;
  },
>(suggestions: T[]): T[] {
  return [...suggestions].sort((a, b) => {
    if (b.mutualFollowerCount !== a.mutualFollowerCount) {
      return b.mutualFollowerCount - a.mutualFollowerCount;
    }
    return b.sharedLeagueCount !== a.sharedLeagueCount
      ? b.sharedLeagueCount - a.sharedLeagueCount
      : a.displayName.localeCompare(b.displayName);
  });
}

/**
 * The rows either side of the viewer on the season board, nearest first and
 * alternating above and below, so a player at P40 of 45 is offered P39 and P41
 * rather than the three leaders they will never catch. Unranked viewers (no
 * scored session yet) get the top of the board instead.
 *
 * `include` carries every exclusion (the viewer, people already followed,
 * blocked either way, rows with no username) so this stays a pure ordering
 * rule that a test can pin.
 */
export function pickNearbyRows<T>(
  ranked: readonly T[],
  viewerIndex: number,
  include: (row: T) => boolean,
  limit: number,
): Array<T & { position: 'above' | 'below' | 'top' }> {
  if (limit <= 0) {
    return [];
  }
  if (viewerIndex < 0) {
    return ranked
      .filter(include)
      .slice(0, limit)
      .map((row) => ({ ...row, position: 'top' as const }));
  }

  const picked: Array<T & { position: 'above' | 'below' | 'top' }> = [];
  let above = viewerIndex - 1;
  let below = viewerIndex + 1;
  while (picked.length < limit && (above >= 0 || below < ranked.length)) {
    while (above >= 0 && !include(ranked[above]!)) {
      above -= 1;
    }
    if (above >= 0 && picked.length < limit) {
      picked.push({ ...ranked[above]!, position: 'above' });
      above -= 1;
    }
    while (below < ranked.length && !include(ranked[below]!)) {
      below += 1;
    }
    if (below < ranked.length && picked.length < limit) {
      picked.push({ ...ranked[below]!, position: 'below' });
      below += 1;
    }
  }
  return picked;
}

/**
 * Players to follow for someone with no league to draw them from: the people
 * around them on the season board. 26 of the 43 players who had scored by
 * November 2026 were in no league and followed nobody, and for them every
 * other suggestion surface rendered nothing.
 */
export const getPlayersNearYou = query({
  args: { limit: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const viewer = await getViewer(ctx);
    if (!viewer) {
      return [];
    }
    const limit = Math.min(Math.max(args.limit ?? 5, 1), MAX_SUGGESTED_FOLLOWS);

    const [follows, hidden, season] = await Promise.all([
      ctx.db
        .query('follows')
        .withIndex('by_follower', (q) => q.eq('followerId', viewer._id))
        .take(MAX_FOLLOWS_PER_USER),
      getHiddenUserIds(ctx, viewer._id),
      getDefaultLeaderboardSeason(ctx),
    ]);
    const excludedUserIds = new Set<Id<'users'>>([
      viewer._id,
      ...follows.map((follow) => follow.followeeId),
      ...hidden,
    ]);

    const ranked = await loadCombinedSeasonRows(ctx, { season });
    const viewerIndex = ranked.findIndex((row) => row.userId === viewer._id);
    const nearby = pickNearbyRows(
      ranked,
      viewerIndex,
      (row) => !excludedUserIds.has(row.userId) && row.username !== undefined,
      limit,
    );

    return nearby.flatMap((row) =>
      // The guard above already required a username; this is the same
      // narrowing-lost-across-helpers rule as the league suggestions.
      row.username === undefined
        ? []
        : [
            {
              _id: row.userId,
              username: row.username,
              displayName: row.displayName ?? row.username,
              avatarUrl: row.avatarUrl,
              ...toPlayerColors(row),
              rank: row.rank,
              points: row.top5Points + row.h2hPoints,
              position: row.position,
            },
          ],
    );
  },
});

export const follow = mutation({
  args: { followeeId: v.id('users') },
  handler: async (ctx, args) => {
    const viewer = requireViewer(await getViewer(ctx));

    if (args.followeeId === viewer._id) {
      throw new Error('Cannot follow yourself');
    }

    const target = await ctx.db.get(args.followeeId);
    if (!target || isFamilyPlayer(target)) {
      throw new Error('User not found');
    }
    if (await isBlockedEitherWay(ctx, viewer._id, args.followeeId)) {
      throw new ConvexError("You can't follow this player");
    }

    const existing = await ctx.db
      .query('follows')
      .withIndex('by_follower_followee', (q) =>
        q.eq('followerId', viewer._id).eq('followeeId', args.followeeId),
      )
      .unique();

    if (existing) {
      return existing._id;
    }

    const existingFollows = await ctx.db
      .query('follows')
      .withIndex('by_follower', (q) => q.eq('followerId', viewer._id))
      .take(MAX_FOLLOWS_PER_USER + 1);
    if (existingFollows.length >= MAX_FOLLOWS_PER_USER) {
      throw new Error(
        'You have reached the maximum number of users you can follow',
      );
    }

    const followId = await ctx.db.insert('follows', {
      followerId: viewer._id,
      followeeId: args.followeeId,
      createdAt: Date.now(),
    });
    await applyFollowEdgeDelta(ctx, viewer._id, args.followeeId, 1);
    // The one place a follow is visible to the person followed. Without it
    // following was a one-way read: nobody learned they had an audience.
    await createNewFollowerNotification(ctx, viewer, target);
    return followId;
  },
});

export const unfollow = mutation({
  args: { followeeId: v.id('users') },
  handler: async (ctx, args) => {
    const viewer = requireViewer(await getViewer(ctx));

    const existing = await ctx.db
      .query('follows')
      .withIndex('by_follower_followee', (q) =>
        q.eq('followerId', viewer._id).eq('followeeId', args.followeeId),
      )
      .unique();

    if (existing) {
      await ctx.db.delete(existing._id);
      await applyFollowEdgeDelta(ctx, viewer._id, args.followeeId, -1);
    }
  },
});

/** Returns IDs of all users the viewer follows. Used for batch follow-state lookups. */
export const getViewerFollowedIds = query({
  args: {},
  handler: async (ctx) => {
    const viewer = await getViewer(ctx);
    if (!viewer) {
      return [];
    }
    const follows = await ctx.db
      .query('follows')
      .withIndex('by_follower', (q) => q.eq('followerId', viewer._id))
      .take(MAX_FOLLOWS_PER_USER);
    return follows.map((f) => f.followeeId as string);
  },
});

export const isFollowing = query({
  args: { followeeId: v.id('users') },
  handler: async (ctx, args) => {
    const viewer = await getViewer(ctx);
    if (!viewer) {
      return false;
    }

    const existing = await ctx.db
      .query('follows')
      .withIndex('by_follower_followee', (q) =>
        q.eq('followerId', viewer._id).eq('followeeId', args.followeeId),
      )
      .unique();

    return existing !== null;
  },
});

export const getFollowCounts = query({
  args: { userId: v.id('users') },
  handler: async (ctx, args) => {
    // Denormalized counts kept in sync by follow/unfollow and account deletion
    // (see lib/followCounts.ts), so this is a single point read rather than a
    // scan of every follow edge plus a lookup of each related user.
    const user = await ctx.db.get(args.userId);
    return {
      followerCount: user?.followerCount ?? 0,
      followingCount: user?.followingCount ?? 0,
    };
  },
});

/** List users who follow the given user. Requires viewer (logged in). */
export const listFollowers = query({
  args: { userId: v.id('users') },
  handler: async (ctx, args) => {
    const viewer = await getViewer(ctx);
    if (!viewer) {
      return null;
    }

    const followerIds: Id<'users'>[] = [];
    for await (const follow of ctx.db
      .query('follows')
      .withIndex('by_followee', (q) => q.eq('followeeId', args.userId))) {
      followerIds.push(follow.followerId);
    }

    const users = await getExistingUsersForFollows(ctx, followerIds);

    return await withFollowListContext(ctx, viewer._id, users);
  },
});

/** List users that the given user follows. Requires viewer (logged in). */
export const listFollowing = query({
  args: { userId: v.id('users') },
  handler: async (ctx, args) => {
    const viewer = await getViewer(ctx);
    if (!viewer) {
      return null;
    }

    const follows = await ctx.db
      .query('follows')
      .withIndex('by_follower', (q) => q.eq('followerId', args.userId))
      .take(MAX_FOLLOWS_PER_USER);

    const users = await Promise.all(
      follows.map((f) => ctx.db.get(f.followeeId)),
    );

    return await withFollowListContext(
      ctx,
      viewer._id,
      users.filter((u): u is NonNullable<typeof u> => u != null),
    );
  },
});

export const getSuggestedLeagueMembersToFollow = query({
  args: { limit: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const viewer = await getViewer(ctx);
    if (!viewer) {
      return [];
    }

    const limit = Math.min(Math.max(args.limit ?? 3, 1), MAX_SUGGESTED_FOLLOWS);

    const memberships = await ctx.db
      .query('leagueMembers')
      .withIndex('by_user', (q) => q.eq('userId', viewer._id))
      .take(MAX_SUGGESTION_SOURCE_LEAGUES);

    if (memberships.length === 0) {
      return [];
    }

    const follows = await ctx.db
      .query('follows')
      .withIndex('by_follower', (q) => q.eq('followerId', viewer._id))
      .take(MAX_FOLLOWS_PER_USER);

    const excludedUserIds = new Set<Id<'users'>>([
      viewer._id,
      ...follows.map((follow) => follow.followeeId),
      ...(await getHiddenUserIds(ctx, viewer._id)),
    ]);

    const candidates = new Map<
      Id<'users'>,
      { sharedLeagueNames: string[]; sharedLeagueCount: number }
    >();

    for (const membership of memberships) {
      const league = await ctx.db.get(membership.leagueId);
      if (!league) {
        continue;
      }

      const leagueMembers = await ctx.db
        .query('leagueMembers')
        .withIndex('by_league', (q) => q.eq('leagueId', membership.leagueId))
        .take(MAX_FOLLOWS_PER_USER);

      for (const leagueMember of leagueMembers) {
        if (excludedUserIds.has(leagueMember.userId)) {
          continue;
        }

        const existing = candidates.get(leagueMember.userId);
        if (existing) {
          existing.sharedLeagueCount += 1;
          if (
            existing.sharedLeagueNames.length < 2 &&
            !existing.sharedLeagueNames.includes(league.name)
          ) {
            existing.sharedLeagueNames.push(league.name);
          }
          continue;
        }

        candidates.set(leagueMember.userId, {
          sharedLeagueNames: [league.name],
          sharedLeagueCount: 1,
        });
      }
    }

    const users = await Promise.all(
      Array.from(candidates.keys()).map(async (userId) => {
        const user = await ctx.db.get(userId);
        if (!user?.username || !user.displayName) {
          return null;
        }

        const candidate = candidates.get(userId);
        if (!candidate) {
          return null;
        }

        return {
          _id: user._id,
          // Deliberately inline, not toUserIdentity(): the guard above narrows
          // these two to `string` and callers depend on that. TypeScript
          // narrows the property expression, not the object, so passing `user`
          // into a helper would widen them back to `string | undefined`.
          username: user.username,
          displayName: user.displayName,
          avatarUrl: user.avatarUrl,
          ...toPlayerColors(user),
          sharedLeagueCount: candidate.sharedLeagueCount,
          sharedLeagueNames: candidate.sharedLeagueNames,
        };
      }),
    );

    const ranked = users
      .filter((user): user is NonNullable<typeof user> => user !== null)
      .sort((a, b) =>
        b.sharedLeagueCount !== a.sharedLeagueCount
          ? b.sharedLeagueCount - a.sharedLeagueCount
          : a.displayName.localeCompare(b.displayName),
      );

    // "Two people you follow follow them" is a stronger reason to follow
    // someone than "you are both in the Monaco Masters league", so mutuals
    // decide the final order — but only among the shortlist, to keep the work
    // bounded. See MAX_MUTUAL_CANDIDATES.
    const shortlist = ranked.slice(0, MAX_MUTUAL_CANDIDATES);
    const viewerFolloweeIds = new Set(
      follows.map((follow) => follow.followeeId),
    );

    const withMutuals = await Promise.all(
      shortlist.map(async (candidate) => {
        const candidateFollowers = await ctx.db
          .query('follows')
          .withIndex('by_followee', (q) => q.eq('followeeId', candidate._id))
          .take(MAX_MUTUAL_FOLLOWER_SCAN);

        const mutualIds = intersectMutualFollowers(
          candidateFollowers.map((follow) => follow.followerId),
          viewerFolloweeIds,
        );

        const namedMutuals = await getExistingUsersForFollows(
          ctx,
          mutualIds.slice(0, MAX_MUTUAL_NAMES),
        );

        return {
          ...candidate,
          mutualFollowerCount: mutualIds.length,
          // Inline, not toUserIdentity(): that helper returns the fields as
          // `string | undefined`, and the UI links to `/p/$username`. Same
          // narrowing reason as the candidate mapping above.
          mutualFollowers: namedMutuals
            .map((user) =>
              user.username && user.displayName
                ? {
                    username: user.username,
                    displayName: user.displayName,
                    avatarUrl: user.avatarUrl,
                    ...toPlayerColors(user),
                  }
                : null,
            )
            .filter((user): user is NonNullable<typeof user> => user !== null),
        };
      }),
    );

    return rankSuggestionsByMutuals(withMutuals).slice(0, limit);
  },
});
