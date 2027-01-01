import {
  isFamilyPlayer,
  isFamilyPlayerId,
  loadFamilyPlayers,
  removeLeagueMembership,
} from './lib/familyPlayers';
import { ConvexError, v } from 'convex/values';

import type { Doc, Id } from './_generated/dataModel';
import type { MutationCtx } from './_generated/server';
import type { QueryCtx } from './_generated/server';
import { mutation, query } from './_generated/server';
import { getOrCreateViewer, getViewer, requireViewer } from './lib/auth';
import { getCurrentSeason } from './lib/season';
import {
  getLeagueEntitlement,
  isLeagueCreateLimitReached,
} from './lib/entitlements';
import {
  hashLeaguePassword,
  isHashedLeaguePassword,
  verifyLeaguePassword,
} from './lib/leaguePassword';
import { ANONYMOUS_NAME } from '@grandprixpicks/shared/displayName';
import { isOwnPick } from './lib/ownPicks';
import { toPlayerColors } from './lib/userIdentity';

const SLUG_REGEX = /^[a-z0-9][a-z0-9-]*[a-z0-9]$/;
const RESERVED_LEAGUE_SLUGS = new Set(['create']);

// Failed password-protected joins allowed before a (user, league) is locked
// out, and how long the counting window / lockout last.
const MAX_FAILED_JOIN_ATTEMPTS = 5;
const JOIN_ATTEMPT_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const JOIN_LOCKOUT_MS = 15 * 60 * 1000; // 15 minutes

// League membership views currently materialize the full roster in one request.
// Keep the write-side contract aligned with that bounded read pattern.
const MAX_LEAGUE_MEMBERS = 5000;

export function countAdmins(
  members: ReadonlyArray<{ role: 'admin' | 'member' }>,
): number {
  return members.reduce(
    (count, member) => count + (member.role === 'admin' ? 1 : 0),
    0,
  );
}

function requireLeagueCounts(league: Doc<'leagues'>): {
  memberCount: number;
  adminCount: number;
} {
  if (league.memberCount === undefined || league.adminCount === undefined) {
    throw new Error('League counts are missing.');
  }

  return {
    memberCount: league.memberCount,
    adminCount: league.adminCount,
  };
}

function validateSlug(slug: string): string {
  const trimmed = slug.trim().toLowerCase();
  if (trimmed.length < 3 || trimmed.length > 30) {
    throw new ConvexError('League links need 3 to 30 characters.');
  }
  if (RESERVED_LEAGUE_SLUGS.has(trimmed)) {
    throw new ConvexError('That link is reserved. Try another.');
  }
  if (!SLUG_REGEX.test(trimmed)) {
    throw new ConvexError(
      'Use lowercase letters, numbers and hyphens, with no hyphen at either end.',
    );
  }
  return trimmed;
}

async function requireLeagueAdmin(
  ctx: MutationCtx,
  leagueId: Id<'leagues'>,
  userId: Id<'users'>,
) {
  const membership = await ctx.db
    .query('leagueMembers')
    .withIndex('by_league_user', (q) =>
      q.eq('leagueId', leagueId).eq('userId', userId),
    )
    .unique();
  if (!membership || membership.role !== 'admin') {
    throw new ConvexError('Only league admins can do that.');
  }
  return membership;
}

/**
 * Whether the league's creator is still in it as an admin.
 *
 * The creator holds the two powers no other admin has: deleting the league,
 * and not being removable or demotable by anyone else. A creator who has left
 * or stepped down hands both to the admins who remain, or a league whose
 * creator walked away could never be deleted.
 */
async function creatorIsActiveAdmin(
  ctx: QueryCtx | MutationCtx,
  league: Doc<'leagues'>,
): Promise<boolean> {
  const membership = await ctx.db
    .query('leagueMembers')
    .withIndex('by_league_user', (q) =>
      q.eq('leagueId', league._id).eq('userId', league.createdBy),
    )
    .unique();
  return membership?.role === 'admin';
}

async function canDeleteLeague(
  ctx: QueryCtx | MutationCtx,
  league: Doc<'leagues'>,
  viewerId: Id<'users'>,
): Promise<boolean> {
  return (
    league.createdBy === viewerId || !(await creatorIsActiveAdmin(ctx, league))
  );
}

/** Another admin may not demote or remove the creator while they lead it. */
async function requireNotCreator(
  ctx: MutationCtx,
  leagueId: Id<'leagues'>,
  targetUserId: Id<'users'>,
  viewerId: Id<'users'>,
) {
  if (targetUserId === viewerId) {
    return;
  }
  const league = await ctx.db.get(leagueId);
  if (
    league &&
    league.createdBy === targetUserId &&
    (await creatorIsActiveAdmin(ctx, league))
  ) {
    throw new ConvexError(
      'The league creator can’t be removed or made a member.',
    );
  }
}

/**
 * Record a failed password-protected join attempt and lock the (user, league)
 * pair out once too many failures accumulate within the window. Throttles
 * automated password guessing against private leagues.
 */
async function registerFailedJoinAttempt(
  ctx: MutationCtx,
  userId: Id<'users'>,
  leagueId: Id<'leagues'>,
  existing: Doc<'leagueJoinAttempts'> | null,
  now: number,
): Promise<void> {
  if (!existing) {
    await ctx.db.insert('leagueJoinAttempts', {
      userId,
      leagueId,
      failedCount: 1,
      windowStartedAt: now,
    });
    return;
  }

  // Start a fresh window if the previous one has elapsed.
  if (now - existing.windowStartedAt > JOIN_ATTEMPT_WINDOW_MS) {
    await ctx.db.patch(existing._id, {
      failedCount: 1,
      windowStartedAt: now,
      lockedUntil: undefined,
    });
    return;
  }

  const failedCount = existing.failedCount + 1;
  await ctx.db.patch(existing._id, {
    failedCount,
    lockedUntil:
      failedCount >= MAX_FAILED_JOIN_ATTEMPTS
        ? now + JOIN_LOCKOUT_MS
        : existing.lockedUntil,
  });
}

// ──────────────────── Queries ────────────────────

/**
 * The body of {@link getMyLeagues}, callable from another query. Shared with
 * `home.getDashboardPageData`.
 */
export async function loadMyLeagues(ctx: QueryCtx) {
  {
    const viewer = await getViewer(ctx);
    if (!viewer) {
      return [];
    }

    const memberships = await ctx.db
      .query('leagueMembers')
      .withIndex('by_user', (q) => q.eq('userId', viewer._id))
      .take(MAX_LEAGUE_MEMBERS);

    const leagues = await Promise.all(
      memberships.map(async (m) => {
        const league = await ctx.db.get(m.leagueId);
        if (!league) {
          return null;
        }
        const counts = requireLeagueCounts(league);

        return {
          _id: league._id,
          name: league.name,
          slug: league.slug,
          description: league.description,
          season: league.season,
          memberCount: counts.memberCount,
          viewerRole: m.role,
          visibility: league.visibility,
        };
      }),
    );

    return leagues.filter(Boolean);
  }
}

export const getMyLeagues = query({
  args: {},
  handler: async (ctx) => await loadMyLeagues(ctx),
});

export const listPublicLeagues = query({
  args: {
    season: v.optional(v.number()),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const viewer = await getViewer(ctx);
    const season = args.season ?? (await getCurrentSeason(ctx));
    const limit = Math.min(Math.max(args.limit ?? 50, 1), 200);

    const publicLeagues = await ctx.db
      .query('leagues')
      .withIndex('by_season_and_visibility', (q) =>
        q.eq('season', season).eq('visibility', 'public'),
      )
      .take(MAX_LEAGUE_MEMBERS);

    const leagues = await Promise.all(
      publicLeagues.map(async (league) => {
        const viewerMembership =
          viewer != null
            ? await ctx.db
                .query('leagueMembers')
                .withIndex('by_league_user', (q) =>
                  q.eq('leagueId', league._id).eq('userId', viewer._id),
                )
                .unique()
            : null;
        const counts = requireLeagueCounts(league);

        return {
          _id: league._id,
          name: league.name,
          slug: league.slug,
          description: league.description,
          season: league.season,
          memberCount: counts.memberCount,
          viewerRole: viewerMembership?.role ?? null,
          createdAt: league.createdAt,
        };
      }),
    );

    return leagues
      .sort((a, b) =>
        b.memberCount !== a.memberCount
          ? b.memberCount - a.memberCount
          : b.createdAt - a.createdAt,
      )
      .slice(0, limit);
  },
});

export const getLeagueBySlug = query({
  args: { slug: v.string() },
  handler: async (ctx, args) => {
    const viewer = await getViewer(ctx);

    const league = await ctx.db
      .query('leagues')
      .withIndex('by_slug', (q) => q.eq('slug', args.slug))
      .unique();

    if (!league) {
      return null;
    }

    const viewerMembership =
      viewer != null
        ? await ctx.db
            .query('leagueMembers')
            .withIndex('by_league_user', (q) =>
              q.eq('leagueId', league._id).eq('userId', viewer._id),
            )
            .unique()
        : null;
    const counts = requireLeagueCounts(league);

    return {
      _id: league._id,
      name: league.name,
      slug: league.slug,
      description: league.description,
      season: league.season,
      memberCount: counts.memberCount,
      adminCount: counts.adminCount,
      viewerRole: viewerMembership?.role ?? null,
      viewerCanDelete:
        viewer != null &&
        viewerMembership?.role === 'admin' &&
        (await canDeleteLeague(ctx, league, viewer._id)),
      hasPassword: !!league.password,
      createdBy: league.createdBy,
      visibility: league.visibility,
    };
  },
});

export const getLeagueMembers = query({
  args: { leagueId: v.id('leagues'), raceId: v.optional(v.id('races')) },
  handler: async (ctx, args) => {
    const viewer = await getViewer(ctx);
    if (!viewer) {
      return [];
    }

    const members = await ctx.db
      .query('leagueMembers')
      .withIndex('by_league', (q) => q.eq('leagueId', args.leagueId))
      .take(MAX_LEAGUE_MEMBERS);

    // Only return members if viewer is a member
    const isMember = members.some((m) => m.userId === viewer._id);
    if (!isMember) {
      return [];
    }

    const users = await Promise.all(members.map((m) => ctx.db.get(m.userId)));
    const userMap = new Map(
      users
        .filter((user): user is NonNullable<typeof user> => user !== null)
        .map((user) => [user._id, user]),
    );

    let raceTop5Predictions = new Set<Id<'users'>>();
    let raceH2HPredictions = new Set<Id<'users'>>();
    if (args.raceId !== undefined) {
      for await (const prediction of ctx.db
        .query('predictions')
        .withIndex('by_race_session', (q) =>
          q.eq('raceId', args.raceId!).eq('sessionType', 'race'),
        )) {
        // "Has picked" means the member picked, not that a default was used.
        if (isOwnPick(prediction)) {
          raceTop5Predictions.add(prediction.userId);
        }
      }

      for await (const prediction of ctx.db
        .query('h2hPredictions')
        .withIndex('by_race_session', (q) =>
          q.eq('raceId', args.raceId!).eq('sessionType', 'race'),
        )) {
        if (isOwnPick(prediction)) {
          raceH2HPredictions.add(prediction.userId);
        }
      }
    }

    const enriched = await Promise.all(
      members.map(async (m) => {
        const user = userMap.get(m.userId);

        return {
          _id: m._id,
          userId: m.userId,
          role: m.role,
          joinedAt: m.joinedAt,
          displayName: user?.displayName ?? user?.username ?? ANONYMOUS_NAME,
          username: user?.username ?? ANONYMOUS_NAME,
          /** A family player: a nickname, no profile to link to. */
          familyPlayer: isFamilyPlayer(user),
          /** Managed by the viewer, who can remove them from the league. */
          managedByViewer: user?.managedBy === viewer._id,
          avatarUrl: user?.avatarUrl,
          ...toPlayerColors(user),
          top5Picked:
            args.raceId !== undefined
              ? raceTop5Predictions.has(m.userId)
              : undefined,
          h2hPicked:
            args.raceId !== undefined
              ? raceH2HPredictions.has(m.userId)
              : undefined,
        };
      }),
    );

    // Admins first, then by join date
    return enriched.sort((a, b) => {
      if (a.role !== b.role) {
        return a.role === 'admin' ? -1 : 1;
      }
      return a.joinedAt - b.joinedAt;
    });
  },
});

export const isSlugAvailable = query({
  args: { slug: v.string() },
  handler: async (ctx, args) => {
    const trimmed = args.slug.trim().toLowerCase();
    if (trimmed.length < 3 || trimmed.length > 30) {
      return false;
    }
    if (RESERVED_LEAGUE_SLUGS.has(trimmed)) {
      return false;
    }
    if (!SLUG_REGEX.test(trimmed)) {
      return false;
    }

    const existing = await ctx.db
      .query('leagues')
      .withIndex('by_slug', (q) => q.eq('slug', trimmed))
      .unique();

    return !existing;
  },
});

export const getMyLeagueUsage = query({
  args: { season: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const viewer = await getViewer(ctx);
    if (!viewer) {
      return null;
    }

    const season = args.season ?? (await getCurrentSeason(ctx));
    const { plan, isPro, limits } = await getLeagueEntitlement(
      ctx,
      viewer._id,
      season,
    );

    const createdLeagues = await ctx.db
      .query('leagues')
      .withIndex('by_createdBy_and_season', (q) =>
        q.eq('createdBy', viewer._id).eq('season', season),
      )
      .take(MAX_LEAGUE_MEMBERS);

    let createdPrivate = 0;
    let createdPublic = 0;
    for (const league of createdLeagues) {
      if (league.visibility === 'private') {
        createdPrivate += 1;
      }
      if (league.visibility === 'public') {
        createdPublic += 1;
      }
    }

    const memberships = await ctx.db
      .query('leagueMembers')
      .withIndex('by_user', (q) => q.eq('userId', viewer._id))
      .take(MAX_LEAGUE_MEMBERS);

    let joinedPrivate = 0;
    let joinedPublic = 0;
    for (const membership of memberships) {
      if (membership.role !== 'member') {
        continue;
      }
      const league = await ctx.db.get(membership.leagueId);
      if (!league || league.season !== season) {
        continue;
      }
      if (league.visibility === 'private') {
        joinedPrivate += 1;
      }
      if (league.visibility === 'public') {
        joinedPublic += 1;
      }
    }

    return {
      season,
      plan,
      isPro,
      // Deprecated alias, kept until the subscription ships so nothing reading
      // the old field breaks mid-migration. Prefer `isPro`.
      hasSeasonPass: isPro,
      limits,
      usage: {
        createdPrivate,
        createdPublic,
        joinedPrivate,
        joinedPublic,
      },
    };
  },
});

// ──────────────────── Mutations ────────────────────

const visibilityValidator = v.optional(
  v.union(v.literal('private'), v.literal('public')),
);

export const createLeague = mutation({
  args: {
    name: v.string(),
    slug: v.string(),
    description: v.optional(v.string()),
    password: v.optional(v.string()),
    visibility: visibilityValidator,
  },
  handler: async (ctx, args) => {
    const viewer = requireViewer(await getOrCreateViewer(ctx));
    const now = Date.now();

    const visibility = args.visibility ?? 'private';
    if (visibility === 'public' && args.password?.trim()) {
      throw new Error('Public leagues cannot have a password');
    }

    const name = args.name.trim();
    if (name.length < 1 || name.length > 50) {
      throw new ConvexError('League names need 1 to 50 characters.');
    }

    const slug = validateSlug(args.slug);

    // Uniqueness check
    const existing = await ctx.db
      .query('leagues')
      .withIndex('by_slug', (q) => q.eq('slug', slug))
      .unique();
    if (existing) {
      throw new ConvexError('That link is taken. Try another.');
    }

    const description = args.description?.trim();
    if (description && description.length > 200) {
      throw new ConvexError('Keep the description to 200 characters.');
    }

    const plainPassword =
      visibility === 'private' ? args.password?.trim() || undefined : undefined;
    const password = plainPassword
      ? await hashLeaguePassword(plainPassword)
      : undefined;

    const season = await getCurrentSeason(ctx);
    const { limits } = await getLeagueEntitlement(ctx, viewer._id, season);

    // Count leagues created by this user for the season, by visibility.
    const createdLeagues = await ctx.db
      .query('leagues')
      .withIndex('by_createdBy_and_season', (q) =>
        q.eq('createdBy', viewer._id).eq('season', season),
      )
      .take(MAX_LEAGUE_MEMBERS);

    let createdPrivate = 0;
    let createdPublic = 0;
    for (const league of createdLeagues) {
      if (league.visibility === 'private') {
        createdPrivate += 1;
      }
      if (league.visibility === 'public') {
        createdPublic += 1;
      }
    }

    const createLimitReached = isLeagueCreateLimitReached(limits, visibility, {
      createdPrivate,
      createdPublic,
    });

    if (visibility === 'private' && createLimitReached) {
      throw new ConvexError(
        `${limits.maxPrivateLeaguesCreated} is the maximum number of private leagues you can create this season.`,
      );
    }

    if (visibility === 'public' && createLimitReached) {
      throw new ConvexError(
        limits.maxPublicLeaguesCreated === 1
          ? 'You already have a public league this season.'
          : `You’ve created ${limits.maxPublicLeaguesCreated} public leagues, the most you can have this season.`,
      );
    }

    const leagueId = await ctx.db.insert('leagues', {
      name,
      slug,
      description: description || undefined,
      password,
      visibility,
      createdBy: viewer._id,
      season,
      memberCount: 1,
      adminCount: 1,
      createdAt: now,
      updatedAt: now,
    });

    await ctx.db.insert('leagueMembers', {
      leagueId,
      userId: viewer._id,
      role: 'admin',
      joinedAt: now,
    });

    return { leagueId, slug };
  },
});

export const joinLeague = mutation({
  args: {
    leagueId: v.id('leagues'),
    password: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const viewer = requireViewer(await getOrCreateViewer(ctx));

    const league = await ctx.db.get(args.leagueId);
    if (!league) {
      throw new ConvexError('This league no longer exists.');
    }

    const season = league.season;
    const { limits } = await getLeagueEntitlement(ctx, viewer._id, season);

    if (league.password) {
      const now = Date.now();
      const attempt = await ctx.db
        .query('leagueJoinAttempts')
        .withIndex('by_user_league', (q) =>
          q.eq('userId', viewer._id).eq('leagueId', league._id),
        )
        .unique();

      if (attempt?.lockedUntil && attempt.lockedUntil > now) {
        // A ConvexError: production hides the text of a plain Error.
        throw new ConvexError(
          'Too many incorrect passwords. Try again in 15 minutes.',
        );
      }

      const provided = args.password?.trim() ?? '';
      const ok =
        provided.length > 0 &&
        (await verifyLeaguePassword(provided, league.password));

      if (!ok) {
        await registerFailedJoinAttempt(
          ctx,
          viewer._id,
          league._id,
          attempt,
          now,
        );
        // Returned, not thrown: a thrown mutation rolls back its writes, so
        // throwing here discarded the attempt just recorded and the lockout
        // could never be reached.
        return {
          joined: false as const,
          reason: 'incorrect_password' as const,
        };
      }

      // Success: clear the throttle and migrate any legacy plaintext password
      // to a hash now that we have the cleartext to re-hash.
      if (attempt) {
        await ctx.db.delete(attempt._id);
      }
      if (!isHashedLeaguePassword(league.password)) {
        await ctx.db.patch(league._id, {
          password: await hashLeaguePassword(provided),
        });
      }
    }

    const existingMembership = await ctx.db
      .query('leagueMembers')
      .withIndex('by_league_user', (q) =>
        q.eq('leagueId', league._id).eq('userId', viewer._id),
      )
      .unique();
    if (existingMembership) {
      // Joining is idempotent: a double-submit or a stale reactive query can
      // re-fire the mutation after the membership already exists. Return the
      // success shape rather than throwing — the user's intent (be a member)
      // is already satisfied.
      return {
        joined: true as const,
        leagueId: league._id,
        slug: league.slug,
        alreadyMember: true,
      };
    }

    const currentMembers = await ctx.db
      .query('leagueMembers')
      .withIndex('by_league', (q) => q.eq('leagueId', league._id))
      .take(MAX_LEAGUE_MEMBERS + 1);
    if (currentMembers.length >= MAX_LEAGUE_MEMBERS) {
      throw new ConvexError('This league is full.');
    }

    // Count existing memberships by visibility for this season.
    const memberships = await ctx.db
      .query('leagueMembers')
      .withIndex('by_user', (q) => q.eq('userId', viewer._id))
      .take(MAX_LEAGUE_MEMBERS);

    let privateJoined = 0;
    let publicJoined = 0;

    for (const membership of memberships) {
      // "Join" limits only apply to leagues where the user is a regular member.
      if (membership.role !== 'member') {
        continue;
      }

      const mLeague = await ctx.db.get(membership.leagueId);
      if (!mLeague) {
        continue;
      }
      if (mLeague.season !== season) {
        continue;
      }

      if (mLeague.visibility === 'private') {
        privateJoined += 1;
      }
      if (mLeague.visibility === 'public') {
        publicJoined += 1;
      }
    }

    if (
      league.visibility === 'private' &&
      privateJoined >= limits.maxPrivateLeaguesJoined
    ) {
      throw new ConvexError(
        `You’ve used all ${limits.maxPrivateLeaguesJoined} private league spots. Leave one to join another.`,
      );
    }

    if (
      league.visibility === 'public' &&
      publicJoined >= limits.maxPublicLeaguesJoined
    ) {
      throw new ConvexError(
        `You’ve used all ${limits.maxPublicLeaguesJoined} public league spots. Leave one to join another.`,
      );
    }

    await ctx.db.insert('leagueMembers', {
      leagueId: league._id,
      userId: viewer._id,
      role: 'member',
      joinedAt: Date.now(),
    });
    const counts = requireLeagueCounts(league);
    await ctx.db.patch(league._id, {
      memberCount: counts.memberCount + 1,
      updatedAt: Date.now(),
    });

    return {
      joined: true as const,
      leagueId: league._id,
      slug: league.slug,
      alreadyMember: false,
    };
  },
});

export const leaveLeague = mutation({
  args: { leagueId: v.id('leagues') },
  handler: async (ctx, args) => {
    const viewer = requireViewer(await getOrCreateViewer(ctx));

    const membership = await ctx.db
      .query('leagueMembers')
      .withIndex('by_league_user', (q) =>
        q.eq('leagueId', args.leagueId).eq('userId', viewer._id),
      )
      .unique();
    if (!membership) {
      throw new ConvexError('You’re not in this league.');
    }

    // The viewer's family players leave with them: they are only in the
    // league through the viewer.
    const ownFamilyIds = new Set(
      (await loadFamilyPlayers(ctx, viewer._id)).map((player) => player._id),
    );

    if (membership.role === 'admin') {
      const admins = (
        await ctx.db
          .query('leagueMembers')
          .withIndex('by_league', (q) => q.eq('leagueId', args.leagueId))
          .take(MAX_LEAGUE_MEMBERS)
      ).filter((member) => !ownFamilyIds.has(member.userId));
      const adminCount = countAdmins(admins);
      const memberCount = admins.length;

      if (adminCount === 1 && memberCount > 1) {
        throw new ConvexError(
          'You are the last admin. Make another member an admin before leaving.',
        );
      }
    }

    for (const playerId of ownFamilyIds) {
      const familyMembership = await ctx.db
        .query('leagueMembers')
        .withIndex('by_league_user', (q) =>
          q.eq('leagueId', args.leagueId).eq('userId', playerId),
        )
        .unique();
      if (familyMembership) {
        await removeLeagueMembership(ctx, familyMembership);
      }
    }

    await ctx.db.delete(membership._id);
    const league = await ctx.db.get(args.leagueId);
    if (league) {
      const counts = requireLeagueCounts(league);
      await ctx.db.patch(league._id, {
        memberCount: Math.max(0, counts.memberCount - 1),
        adminCount:
          membership.role === 'admin'
            ? Math.max(0, counts.adminCount - 1)
            : counts.adminCount,
        updatedAt: Date.now(),
      });
    }
  },
});

export const updateLeague = mutation({
  args: {
    leagueId: v.id('leagues'),
    name: v.optional(v.string()),
    slug: v.optional(v.string()),
    description: v.optional(v.string()),
    visibility: visibilityValidator,
  },
  handler: async (ctx, args) => {
    const viewer = requireViewer(await getOrCreateViewer(ctx));
    await requireLeagueAdmin(ctx, args.leagueId, viewer._id);

    const league = await ctx.db.get(args.leagueId);
    if (!league) {
      throw new ConvexError('This league no longer exists.');
    }

    const patch: Record<string, unknown> = { updatedAt: Date.now() };

    if (args.name !== undefined) {
      const name = args.name.trim();
      if (name.length < 1 || name.length > 50) {
        throw new ConvexError('League names need 1 to 50 characters.');
      }
      patch.name = name;
    }

    if (args.slug !== undefined) {
      const slug = validateSlug(args.slug);
      if (slug !== league.slug) {
        const existing = await ctx.db
          .query('leagues')
          .withIndex('by_slug', (q) => q.eq('slug', slug))
          .unique();
        if (existing) {
          throw new ConvexError('That link is taken. Try another.');
        }
        patch.slug = slug;
      }
    }

    if (args.description !== undefined) {
      const description = args.description.trim();
      if (description.length > 200) {
        throw new ConvexError('Keep the description to 200 characters.');
      }
      patch.description = description || undefined;
    }

    if (
      args.visibility !== undefined &&
      args.visibility !== league.visibility
    ) {
      throw new Error('League visibility cannot be changed after creation.');
    }

    await ctx.db.patch(args.leagueId, patch);
  },
});

export const setPassword = mutation({
  args: { leagueId: v.id('leagues'), password: v.string() },
  handler: async (ctx, args) => {
    const viewer = requireViewer(await getOrCreateViewer(ctx));
    await requireLeagueAdmin(ctx, args.leagueId, viewer._id);

    const league = await ctx.db.get(args.leagueId);
    if (!league) {
      throw new ConvexError('This league no longer exists.');
    }
    if (league.visibility === 'public') {
      throw new Error('Public leagues cannot have a password');
    }

    const trimmed = args.password.trim();
    if (trimmed.length < 1 || trimmed.length > 50) {
      throw new ConvexError('Passwords need 1 to 50 characters.');
    }

    await ctx.db.patch(args.leagueId, {
      password: await hashLeaguePassword(trimmed),
      updatedAt: Date.now(),
    });
  },
});

export const removePassword = mutation({
  args: { leagueId: v.id('leagues') },
  handler: async (ctx, args) => {
    const viewer = requireViewer(await getOrCreateViewer(ctx));
    await requireLeagueAdmin(ctx, args.leagueId, viewer._id);

    await ctx.db.patch(args.leagueId, {
      password: undefined,
      updatedAt: Date.now(),
    });
  },
});

export const promoteMember = mutation({
  args: { leagueId: v.id('leagues'), userId: v.id('users') },
  handler: async (ctx, args) => {
    const viewer = requireViewer(await getOrCreateViewer(ctx));
    await requireLeagueAdmin(ctx, args.leagueId, viewer._id);

    const membership = await ctx.db
      .query('leagueMembers')
      .withIndex('by_league_user', (q) =>
        q.eq('leagueId', args.leagueId).eq('userId', args.userId),
      )
      .unique();
    if (!membership) {
      throw new ConvexError('That player is no longer in this league.');
    }
    if (membership.role === 'admin') {
      throw new ConvexError('That player is already an admin.');
    }
    if (await isFamilyPlayerId(ctx, args.userId)) {
      throw new ConvexError('Family players can’t be admins.');
    }

    await ctx.db.patch(membership._id, { role: 'admin' });
    const league = await ctx.db.get(args.leagueId);
    if (league) {
      const counts = requireLeagueCounts(league);
      await ctx.db.patch(league._id, {
        adminCount: counts.adminCount + 1,
        updatedAt: Date.now(),
      });
    }
  },
});

export const demoteMember = mutation({
  args: { leagueId: v.id('leagues'), userId: v.id('users') },
  handler: async (ctx, args) => {
    const viewer = requireViewer(await getOrCreateViewer(ctx));
    await requireLeagueAdmin(ctx, args.leagueId, viewer._id);
    await requireNotCreator(ctx, args.leagueId, args.userId, viewer._id);

    if (args.userId === viewer._id) {
      const admins = await ctx.db
        .query('leagueMembers')
        .withIndex('by_league', (q) => q.eq('leagueId', args.leagueId))
        .take(MAX_LEAGUE_MEMBERS);
      const adminCount = countAdmins(admins);
      if (adminCount === 1) {
        throw new ConvexError(
          'You are the last admin. Make another member an admin first.',
        );
      }
    }

    const membership = await ctx.db
      .query('leagueMembers')
      .withIndex('by_league_user', (q) =>
        q.eq('leagueId', args.leagueId).eq('userId', args.userId),
      )
      .unique();
    if (!membership) {
      throw new ConvexError('That player is no longer in this league.');
    }
    if (membership.role === 'member') {
      throw new ConvexError('That player is already a member.');
    }

    await ctx.db.patch(membership._id, { role: 'member' });
    const league = await ctx.db.get(args.leagueId);
    if (league) {
      const counts = requireLeagueCounts(league);
      await ctx.db.patch(league._id, {
        adminCount: Math.max(0, counts.adminCount - 1),
        updatedAt: Date.now(),
      });
    }
  },
});

export const removeMember = mutation({
  args: { leagueId: v.id('leagues'), userId: v.id('users') },
  handler: async (ctx, args) => {
    const viewer = requireViewer(await getOrCreateViewer(ctx));
    await requireLeagueAdmin(ctx, args.leagueId, viewer._id);

    if (args.userId === viewer._id) {
      throw new ConvexError(
        'You can’t remove yourself. Leave the league instead.',
      );
    }
    await requireNotCreator(ctx, args.leagueId, args.userId, viewer._id);

    const membership = await ctx.db
      .query('leagueMembers')
      .withIndex('by_league_user', (q) =>
        q.eq('leagueId', args.leagueId).eq('userId', args.userId),
      )
      .unique();
    if (!membership) {
      throw new ConvexError('That player is no longer in this league.');
    }

    await ctx.db.delete(membership._id);
    const league = await ctx.db.get(args.leagueId);
    if (league) {
      const counts = requireLeagueCounts(league);
      await ctx.db.patch(league._id, {
        memberCount: Math.max(0, counts.memberCount - 1),
        adminCount:
          membership.role === 'admin'
            ? Math.max(0, counts.adminCount - 1)
            : counts.adminCount,
        updatedAt: Date.now(),
      });
    }
  },
});

export const deleteLeague = mutation({
  args: { leagueId: v.id('leagues') },
  handler: async (ctx, args) => {
    const viewer = requireViewer(await getOrCreateViewer(ctx));
    await requireLeagueAdmin(ctx, args.leagueId, viewer._id);
    const league = await ctx.db.get(args.leagueId);
    if (!league) {
      throw new ConvexError('This league no longer exists.');
    }
    if (!(await canDeleteLeague(ctx, league, viewer._id))) {
      throw new ConvexError('Only the league creator can delete it.');
    }

    // Delete all members
    const members = await ctx.db
      .query('leagueMembers')
      .withIndex('by_league', (q) => q.eq('leagueId', args.leagueId))
      .take(MAX_LEAGUE_MEMBERS);

    for (const member of members) {
      await ctx.db.delete(member._id);
    }

    await ctx.db.delete(args.leagueId);
  },
});
