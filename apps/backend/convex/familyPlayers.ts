import { ConvexError, v } from 'convex/values';

import type { Doc, Id } from './_generated/dataModel';
import type { MutationCtx } from './_generated/server';
import { mutation, query } from './_generated/server';
import { getOrCreateViewer, getViewer, requireViewer } from './lib/auth';
import {
  isFamilyPlayer,
  loadFamilyPlayers,
  MAX_FAMILY_PLAYERS,
  normalizeNickname,
  removeFromAllLeagues,
  removeLeagueMembership,
  resolvePlayer,
} from './lib/familyPlayers';
import { syncUserToStandings } from './lib/standings';
import { toPlayerColors } from './lib/userIdentity';
import { startUserDeletion } from './users';

/**
 * Family players: nickname-only players an account holder picks for. See
 * docs/family-players.md and `lib/familyPlayers.ts`.
 */

const MAX_LEAGUE_MEMBERS = 5000;
const MAX_MEMBERSHIPS_PER_PLAYER = 100;

export const myFamilyPlayers = query({
  args: {},
  handler: async (ctx) => {
    const viewer = await getViewer(ctx);
    if (!viewer || isFamilyPlayer(viewer)) {
      return [];
    }
    const players = await loadFamilyPlayers(ctx, viewer._id);
    return await Promise.all(
      players.map(async (player) => {
        const memberships = await ctx.db
          .query('leagueMembers')
          .withIndex('by_user', (q) => q.eq('userId', player._id))
          .take(MAX_MEMBERSHIPS_PER_PLAYER);
        return {
          _id: player._id,
          nickname: player.displayName ?? '',
          ...toPlayerColors(player),
          leagueIds: memberships.map((membership) => membership.leagueId),
        };
      }),
    );
  },
});

export const addFamilyPlayer = mutation({
  args: { nickname: v.string() },
  handler: async (ctx, args) => {
    const viewer = requireViewer(await getOrCreateViewer(ctx));
    if (isFamilyPlayer(viewer)) {
      throw new ConvexError('Not available');
    }
    const nickname = normalizeNickname(args.nickname);
    const existing = await loadFamilyPlayers(ctx, viewer._id);
    if (existing.length >= MAX_FAMILY_PLAYERS) {
      throw new ConvexError(
        `You can add up to ${MAX_FAMILY_PLAYERS} family players`,
      );
    }
    if (
      existing.some(
        (player) =>
          player.displayName?.toLowerCase() === nickname.toLowerCase(),
      )
    ) {
      throw new ConvexError('You already have a player with that nickname');
    }

    const now = Date.now();
    // Never a Clerk id (those start `user_`), so no sign-in can resolve here.
    const clerkUserId = `family:${viewer._id}:${now}:${Math.random()
      .toString(36)
      .slice(2, 10)}`;
    return await ctx.db.insert('users', {
      clerkUserId,
      managedBy: viewer._id,
      displayName: nickname,
      timezone: viewer.timezone,
      locale: viewer.locale,
      units: viewer.units,
      isAdmin: false,
      emailSuppressed: true,
      createdAt: now,
      updatedAt: now,
    });
  },
});

async function requireOwnFamilyPlayer(
  ctx: MutationCtx,
  playerId: Id<'users'>,
): Promise<{ viewer: Doc<'users'>; player: Doc<'users'> }> {
  const viewer = requireViewer(await getOrCreateViewer(ctx));
  const player = await resolvePlayer(ctx, viewer, playerId);
  if (player._id === viewer._id) {
    throw new ConvexError('Player not found');
  }
  return { viewer, player };
}

export const renameFamilyPlayer = mutation({
  args: { playerId: v.id('users'), nickname: v.string() },
  handler: async (ctx, args) => {
    const { viewer, player } = await requireOwnFamilyPlayer(ctx, args.playerId);
    const nickname = normalizeNickname(args.nickname);
    const others = await loadFamilyPlayers(ctx, viewer._id);
    if (
      others.some(
        (other) =>
          other._id !== player._id &&
          other.displayName?.toLowerCase() === nickname.toLowerCase(),
      )
    ) {
      throw new ConvexError('You already have a player with that nickname');
    }
    await ctx.db.patch(player._id, {
      displayName: nickname,
      updatedAt: Date.now(),
    });
    await syncUserToStandings(ctx, player._id, { displayName: nickname });
  },
});

export const removeFamilyPlayer = mutation({
  args: { playerId: v.id('users') },
  handler: async (ctx, args) => {
    const { player } = await requireOwnFamilyPlayer(ctx, args.playerId);
    await removeFromAllLeagues(ctx, player._id);
    await startUserDeletion(ctx, player);
  },
});

export const addFamilyPlayerToLeague = mutation({
  args: { playerId: v.id('users'), leagueId: v.id('leagues') },
  handler: async (ctx, args) => {
    const { viewer, player } = await requireOwnFamilyPlayer(ctx, args.playerId);
    const league = await ctx.db.get(args.leagueId);
    if (!league) {
      throw new ConvexError('League not found');
    }
    if (league.visibility !== 'private') {
      throw new ConvexError('Family players can only join private leagues');
    }
    const viewerMembership = await ctx.db
      .query('leagueMembers')
      .withIndex('by_league_user', (q) =>
        q.eq('leagueId', league._id).eq('userId', viewer._id),
      )
      .unique();
    if (!viewerMembership) {
      throw new ConvexError('Join the league first');
    }
    const existing = await ctx.db
      .query('leagueMembers')
      .withIndex('by_league_user', (q) =>
        q.eq('leagueId', league._id).eq('userId', player._id),
      )
      .unique();
    if (existing) {
      return;
    }
    const memberCount = league.memberCount ?? 0;
    if (memberCount >= MAX_LEAGUE_MEMBERS) {
      throw new ConvexError(
        'This league has reached the maximum number of members',
      );
    }
    await ctx.db.insert('leagueMembers', {
      leagueId: league._id,
      userId: player._id,
      role: 'member',
      joinedAt: Date.now(),
    });
    await ctx.db.patch(league._id, {
      memberCount: memberCount + 1,
      updatedAt: Date.now(),
    });
  },
});

export const removeFamilyPlayerFromLeague = mutation({
  args: { playerId: v.id('users'), leagueId: v.id('leagues') },
  handler: async (ctx, args) => {
    const { player } = await requireOwnFamilyPlayer(ctx, args.playerId);
    const membership = await ctx.db
      .query('leagueMembers')
      .withIndex('by_league_user', (q) =>
        q.eq('leagueId', args.leagueId).eq('userId', player._id),
      )
      .unique();
    if (membership) {
      await removeLeagueMembership(ctx, membership);
    }
  },
});
