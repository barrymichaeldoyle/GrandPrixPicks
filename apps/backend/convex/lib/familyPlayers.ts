import { ConvexError } from 'convex/values';
import type { Doc, Id } from '../_generated/dataModel';
import type { MutationCtx, QueryCtx } from '../_generated/server';
import { isObjectionableName } from '@grandprixpicks/shared/nameFilter';

/**
 * Family players: nickname-only players an account holder picks for, such as
 * children or a parent who doesn't use apps. They are `users` rows with
 * `managedBy` set, so every game table works unchanged, but they have no
 * login, no email, no username and nothing public. See
 * docs/family-players.md.
 */

export const MAX_FAMILY_PLAYERS = 6;
export const FAMILY_NICKNAME_MAX_LENGTH = 20;

export function isFamilyPlayer(
  user: Pick<Doc<'users'>, 'managedBy'> | null | undefined,
): boolean {
  return user?.managedBy !== undefined;
}

export async function isFamilyPlayerId(
  ctx: Pick<QueryCtx, 'db'>,
  userId: Id<'users'>,
): Promise<boolean> {
  return isFamilyPlayer(await ctx.db.get(userId));
}

/**
 * The family players among `userIds`, read once each. For loops that walk
 * picks or scores keyed by user and must leave family players out of a
 * public number.
 */
export async function loadFamilyPlayerIds(
  ctx: Pick<QueryCtx, 'db'>,
  userIds: Iterable<Id<'users'>>,
): Promise<Set<Id<'users'>>> {
  const unique = [...new Set(userIds)];
  const users = await Promise.all(unique.map((id) => ctx.db.get(id)));
  const family = new Set<Id<'users'>>();
  unique.forEach((id, index) => {
    if (isFamilyPlayer(users[index])) {
      family.add(id);
    }
  });
  return family;
}

/** For a denormalised score or standings row. */
export function isPublicRow(row: { familyPlayer?: boolean }): boolean {
  return row.familyPlayer !== true;
}

/**
 * The player a pick read or write is for: the viewer, or a family player the
 * viewer manages. Throws if `playerId` names anyone else.
 */
export async function resolvePlayer(
  ctx: Pick<QueryCtx, 'db'>,
  viewer: Doc<'users'>,
  playerId: Id<'users'> | undefined,
): Promise<Doc<'users'>> {
  if (playerId === undefined || playerId === viewer._id) {
    return viewer;
  }
  const player = await ctx.db.get(playerId);
  if (
    !player ||
    player.managedBy !== viewer._id ||
    player.deletingAt !== undefined
  ) {
    throw new ConvexError('Player not found');
  }
  return player;
}

export function normalizeNickname(raw: string): string {
  const nickname = raw.trim().replace(/\s+/g, ' ');
  if (nickname.length === 0) {
    throw new ConvexError('Enter a nickname');
  }
  if (nickname.length > FAMILY_NICKNAME_MAX_LENGTH) {
    throw new ConvexError(
      `Nicknames can be up to ${FAMILY_NICKNAME_MAX_LENGTH} characters`,
    );
  }
  if (isObjectionableName(nickname)) {
    throw new ConvexError('Choose a different nickname');
  }
  return nickname;
}

const MAX_MEMBERSHIPS_PER_PLAYER = 100;

/** The account holder's family players, oldest first. */
export async function loadFamilyPlayers(
  ctx: Pick<QueryCtx, 'db'>,
  ownerId: Id<'users'>,
): Promise<Array<Doc<'users'>>> {
  const players = await ctx.db
    .query('users')
    .withIndex('by_managedBy', (q) => q.eq('managedBy', ownerId))
    .take(MAX_FAMILY_PLAYERS * 2);
  return players
    .filter((player) => player.deletingAt === undefined)
    .sort((a, b) => a.createdAt - b.createdAt);
}

export async function removeLeagueMembership(
  ctx: MutationCtx,
  membership: Doc<'leagueMembers'>,
) {
  await ctx.db.delete(membership._id);
  const league = await ctx.db.get(membership.leagueId);
  if (league) {
    await ctx.db.patch(league._id, {
      memberCount: Math.max(0, (league.memberCount ?? 1) - 1),
      updatedAt: Date.now(),
    });
  }
}

/** Drops a family player from every league, keeping league counts right. */
export async function removeFromAllLeagues(
  ctx: MutationCtx,
  playerId: Id<'users'>,
) {
  const memberships = await ctx.db
    .query('leagueMembers')
    .withIndex('by_user', (q) => q.eq('userId', playerId))
    .take(MAX_MEMBERSHIPS_PER_PLAYER);
  for (const membership of memberships) {
    await removeLeagueMembership(ctx, membership);
  }
}

/** {@link resolvePlayer} for a query: null rather than a throw. */
export async function resolvePlayerOrNull(
  ctx: Pick<QueryCtx, 'db'>,
  viewer: Doc<'users'> | null,
  playerId: Id<'users'> | undefined,
): Promise<Doc<'users'> | null> {
  if (!viewer) {
    return null;
  }
  try {
    return await resolvePlayer(ctx, viewer, playerId);
  } catch {
    return null;
  }
}
