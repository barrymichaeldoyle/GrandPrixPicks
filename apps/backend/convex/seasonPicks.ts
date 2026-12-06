import {
  defaultSeasonPicksSeason,
  SEASON_PICKS_ANNOUNCED,
  seasonPicksLockAt,
} from '@grandprixpicks/shared/seasonPicks';
import { ConvexError, v } from 'convex/values';

import type { Doc, Id } from './_generated/dataModel';
import type { QueryCtx } from './_generated/server';
import { mutation, query } from './_generated/server';
import { syncDefaultFromSeasonPicks } from './defaultPicks';
import { loadChampionship } from './f1Standings';
import { getOrCreateViewer, getViewer, requireViewer } from './lib/auth';
import { coversRound } from './lib/lineups';
import {
  assertTopFive,
  championshipOrder,
  loadDeclaredPairings,
  type ResolvedPairing,
  resolveTeammatePicks,
  scoreSeasonPick,
  type SeasonPickScore,
  type TeammatePick,
} from './lib/seasonPicks';
import {
  seasonPickScoreValidator,
  teammateChoiceValidator,
  teammatePickValidator,
} from './lib/seasonPicksValidators';
import { getHiddenUserIds } from './moderation';
import schema from './schema';

/**
 * Season picks: a pre-season prediction of the drivers' championship top five
 * and of every team-mate battle, picked once and frozen at the season's lock
 * (`@grandprixpicks/shared/seasonPicks`). `docs/season-picks.md` describes it.
 *
 * Scored on read, never stored: the board recomputes every entry from the
 * championship table each time it is asked. A season has one row per player
 * and one championship, so a read is the rows plus their users plus one pass
 * over the season's results, which stays well inside Convex's read limits at
 * thousands of players. Storing scores would mean rescoring every row on
 * every publish and every amendment, for a board that is read far less often
 * than results change. It is its own board and never feeds the weekly season
 * leaderboard.
 */

/** Bounds the board. Far above today's player count; see the module note. */
const MAX_SEASON_PICKS_ON_BOARD = 2000;

/** The season a call is about, or null when no season has season picks. */
function resolveSeason(season: number | undefined, now: number) {
  const resolved = season ?? defaultSeasonPicksSeason(now);
  if (resolved === null) {
    return null;
  }
  const lockAt = seasonPicksLockAt(resolved);
  return lockAt === null ? null : { season: resolved, lockAt };
}

const picksValidator = v.object({
  topFive: v.array(v.id('drivers')),
  teammatePicks: v.array(teammatePickValidator),
  submittedAt: v.number(),
  updatedAt: v.number(),
});

async function loadSeasonPicks(
  ctx: Pick<QueryCtx, 'db'>,
  userId: Id<'users'>,
  season: number,
) {
  return await ctx.db
    .query('seasonPicks')
    .withIndex('by_user_season', (q) =>
      q.eq('userId', userId).eq('season', season),
    )
    .unique();
}

/**
 * The viewer's season picks, with the season's lock. Null when no season has
 * season picks. `picks` is null for a guest or a player who has not picked.
 */
export const getMySeasonPicks = query({
  args: { season: v.optional(v.number()) },
  returns: v.union(
    v.null(),
    v.object({
      season: v.number(),
      lockAt: v.number(),
      isLocked: v.boolean(),
      picks: v.union(v.null(), picksValidator),
    }),
  ),
  handler: async (ctx, args) => {
    const viewer = await getViewer(ctx);
    return await loadMySeasonPicks(
      ctx,
      viewer?._id ?? null,
      args.season,
      Date.now(),
    );
  },
});

/**
 * Whether season picks and default picks are announced, and the season they
 * are about, for a client that cannot read `SEASON_PICKS_ANNOUNCED` itself.
 *
 * The mobile app has no over-the-air updates, so a constant compiled into a
 * binary could only change with an App Store release. It asks here instead:
 * the backend deploys with the same push that flips the constant. Reads no
 * table and no viewer, so every client shares one cached answer.
 *
 * Unannounced it says only that: no season, no lock.
 */
export const getSeasonPicksStatus = query({
  args: {},
  returns: v.object({
    announced: v.boolean(),
    season: v.union(v.number(), v.null()),
    lockAt: v.union(v.number(), v.null()),
    isLocked: v.boolean(),
  }),
  handler: async () => seasonPicksStatus(SEASON_PICKS_ANNOUNCED, Date.now()),
});

/** The body of {@link getSeasonPicksStatus}, with the flag passed in for tests. */
export function seasonPicksStatus(announced: boolean, now: number) {
  const target = announced ? resolveSeason(undefined, now) : null;
  return {
    announced,
    season: target?.season ?? null,
    lockAt: target?.lockAt ?? null,
    isLocked: target ? now >= target.lockAt : false,
  };
}

// ───────────────────────── The grid to pick from ─────────────────────────

const gridValidator = v.object({
  season: v.number(),
  teams: v.array(
    v.object({
      team: v.string(),
      driver1Id: v.id('drivers'),
      driver2Id: v.id('drivers'),
    }),
  ),
  drivers: v.array(schema.doc('drivers')),
});

/**
 * One pairing per team: the round-1 grid for season picks (what
 * `saveMySeasonPicks` validates against), or each team's latest pairing for
 * default picks (which may name any declared seat, and are edited mid-season).
 */
function pickGridPairings(
  pairings: ReadonlyArray<ResolvedPairing>,
  scope: 'season_picks' | 'default_picks',
): ResolvedPairing[] {
  if (scope === 'season_picks') {
    return pairings.filter((pairing) => coversRound(pairing, 1));
  }
  const byTeam = new Map<string, ResolvedPairing>();
  for (const pairing of pairings) {
    const current = byTeam.get(pairing.team);
    if (!current || pairing.fromRound > current.fromRound) {
      byTeam.set(pairing.team, pairing);
    }
  }
  return [...byTeam.values()];
}

/**
 * The body of {@link getSeasonPicksGrid}, for `home.getDashboardPageData`.
 *
 * Each driver document carries the team of the declared pairing in `team`,
 * not their current `drivers.team`: the grid is next season's, and a driver
 * who moves over the winter must be offered in the car they will race.
 */
export async function loadSeasonPicksGrid(
  ctx: Pick<QueryCtx, 'db'>,
  season: number,
  scope: 'season_picks' | 'default_picks',
) {
  const pairings = pickGridPairings(
    await loadDeclaredPairings(ctx, season),
    scope,
  );
  const drivers: Doc<'drivers'>[] = [];
  const teams: Array<{
    team: string;
    driver1Id: Id<'drivers'>;
    driver2Id: Id<'drivers'>;
  }> = [];
  for (const pairing of pairings) {
    const [driver1, driver2] = await Promise.all([
      ctx.db.get(pairing.driver1Id),
      ctx.db.get(pairing.driver2Id),
    ]);
    if (!driver1 || !driver2) {
      continue;
    }
    teams.push({
      team: pairing.team,
      driver1Id: pairing.driver1Id,
      driver2Id: pairing.driver2Id,
    });
    drivers.push(
      { ...driver1, team: pairing.team },
      { ...driver2, team: pairing.team },
    );
  }
  return { season, teams, drivers };
}

/**
 * The declared grid a season's season picks or default picks are made from:
 * one pairing per team and the drivers in it. Read from the declaration
 * (`@grandprixpicks/shared/teams`), so it exists before the season is seeded.
 * Public: it is the published line-up, nobody's picks.
 */
export const getSeasonPicksGrid = query({
  args: {
    season: v.number(),
    scope: v.union(v.literal('season_picks'), v.literal('default_picks')),
  },
  returns: gridValidator,
  handler: async (ctx, args) =>
    await loadSeasonPicksGrid(ctx, args.season, args.scope),
});

/**
 * The body of {@link getMySeasonPicks}, for `home.getDashboardPageData`, which
 * reads as the viewer it was handed.
 */
export async function loadMySeasonPicks(
  ctx: Pick<QueryCtx, 'db'>,
  viewerId: Id<'users'> | null,
  season: number | undefined,
  now: number,
) {
  const target = resolveSeason(season, now);
  if (!target) {
    return null;
  }
  const row = viewerId
    ? await loadSeasonPicks(ctx, viewerId, target.season)
    : null;
  return {
    ...target,
    isLocked: now >= target.lockAt,
    picks: row
      ? {
          topFive: row.topFive,
          teammatePicks: row.teammatePicks,
          submittedAt: row.submittedAt,
          updatedAt: row.updatedAt,
        }
      : null,
  };
}

/**
 * What the dashboard's season picks card needs, for its SSR read
 * (`home.getDashboardPageData`): the viewer's season picks and the grid they
 * are made from. Null when no season has season picks, and when the card
 * would not show: after the lock for a player who made none. The grid is
 * the picker before the lock and names the drivers in the read-only card
 * after it.
 */
export async function loadSeasonPicksCard(
  ctx: Pick<QueryCtx, 'db'>,
  viewerId: Id<'users'>,
  now: number,
) {
  const mine = await loadMySeasonPicks(ctx, viewerId, undefined, now);
  if (!mine || (mine.isLocked && !mine.picks)) {
    return null;
  }
  const grid = await loadSeasonPicksGrid(ctx, mine.season, 'season_picks');
  return { mine, grid };
}

/**
 * Save or edit the viewer's season picks. Refused once the season's lock has
 * passed, for good. `topFive` is five distinct drivers from the season's
 * round-1 grid, P1 first; `teammatePicks` is at most one driver per team, and
 * may leave teams out. The team-mate each pick is against comes from the
 * declared round-1 pairing, not the client.
 *
 * Also keeps the viewer's default picks in step (see
 * `defaultPicks.syncDefaultFromSeasonPicks`).
 */
export const saveMySeasonPicks = mutation({
  args: {
    season: v.optional(v.number()),
    topFive: v.array(v.id('drivers')),
    teammatePicks: v.array(teammateChoiceValidator),
  },
  returns: v.object({ season: v.number(), updatedAt: v.number() }),
  handler: async (ctx, args) => {
    const viewer = requireViewer(await getOrCreateViewer(ctx));
    const now = Date.now();
    const target = resolveSeason(args.season, now);
    if (!target) {
      throw new ConvexError('There are no season picks for that season');
    }
    if (now >= target.lockAt) {
      throw new ConvexError('Season picks are locked');
    }

    const grid = (await loadDeclaredPairings(ctx, target.season)).filter(
      (pairing) => coversRound(pairing, 1),
    );
    if (grid.length === 0) {
      throw new ConvexError(`No grid is declared for ${target.season}`);
    }
    const allowed = new Set(grid.flatMap((p) => [p.driver1Id, p.driver2Id]));
    assertTopFive(args.topFive, allowed);
    const teammatePicks = resolveTeammatePicks(args.teammatePicks, grid);

    const existing = await loadSeasonPicks(ctx, viewer._id, target.season);
    if (existing) {
      await ctx.db.patch(existing._id, {
        topFive: args.topFive,
        teammatePicks,
        updatedAt: now,
      });
    } else {
      await ctx.db.insert('seasonPicks', {
        userId: viewer._id,
        season: target.season,
        topFive: args.topFive,
        teammatePicks,
        submittedAt: now,
        updatedAt: now,
      });
    }

    await syncDefaultFromSeasonPicks(ctx, {
      userId: viewer._id,
      season: target.season,
      topFive: args.topFive,
      teammatePicks,
      now,
    });

    return { season: target.season, updatedAt: now };
  },
});

/**
 * Another player's season picks, for a profile. Before the lock only the owner
 * sees them: anyone else gets `isHidden: true` and no picks, and is not told
 * whether any exist. Gated on the lock, never on results, like consensus.
 */
export const getUserSeasonPicks = query({
  args: { userId: v.id('users'), season: v.optional(v.number()) },
  returns: v.union(
    v.null(),
    v.object({
      season: v.number(),
      lockAt: v.number(),
      isLocked: v.boolean(),
      isHidden: v.boolean(),
      picks: v.union(v.null(), picksValidator),
    }),
  ),
  handler: async (ctx, args) => {
    const now = Date.now();
    const target = resolveSeason(args.season, now);
    if (!target) {
      return null;
    }
    const isLocked = now >= target.lockAt;
    const viewer = await getViewer(ctx);
    const isOwner = viewer?._id === args.userId;
    const blocked =
      viewer && !isOwner
        ? (await getHiddenUserIds(ctx, viewer._id)).has(args.userId)
        : false;
    if ((!isOwner && !isLocked) || blocked) {
      return { ...target, isLocked, isHidden: true, picks: null };
    }
    const row = await loadSeasonPicks(ctx, args.userId, target.season);
    return {
      ...target,
      isLocked,
      isHidden: false,
      picks: row
        ? {
            topFive: row.topFive,
            teammatePicks: row.teammatePicks,
            submittedAt: row.submittedAt,
            updatedAt: row.updatedAt,
          }
        : null,
    };
  },
});

/**
 * The season picks board: every player's season picks scored against the
 * drivers' championship as it stands, ranked. Its own board, never added to
 * the weekly season leaderboard.
 *
 * Empty before the lock (privacy: not even the entry count). After it,
 * `hasResults` is false and every score is null until the season's first
 * championship session is published; from then each entry is scored "as it
 * stands", and `isFinal` turns true once every race of the season is scored.
 * Equal points share a rank.
 */
export const getSeasonPicksBoard = query({
  args: { season: v.optional(v.number()) },
  returns: v.union(
    v.null(),
    v.object({
      season: v.number(),
      lockAt: v.number(),
      isLocked: v.boolean(),
      hasResults: v.boolean(),
      isFinal: v.boolean(),
      roundsScored: v.number(),
      roundsTotal: v.number(),
      entries: v.array(
        v.object({
          userId: v.id('users'),
          username: v.union(v.string(), v.null()),
          avatarUrl: v.union(v.string(), v.null()),
          rank: v.union(v.number(), v.null()),
          topFive: v.array(v.id('drivers')),
          teammatePicks: v.array(teammatePickValidator),
          score: v.union(v.null(), seasonPickScoreValidator),
        }),
      ),
    }),
  ),
  handler: async (ctx, args) => {
    const now = Date.now();
    const target = resolveSeason(args.season, now);
    if (!target) {
      return null;
    }
    const isLocked = now >= target.lockAt;
    const empty = {
      ...target,
      isLocked,
      hasResults: false,
      isFinal: false,
      roundsScored: 0,
      roundsTotal: 0,
      entries: [],
    };
    if (!isLocked) {
      return empty;
    }

    const table = await loadChampionship(ctx, target.season);
    const order = championshipOrder(table);
    const viewer = await getViewer(ctx);
    const hidden = viewer
      ? await getHiddenUserIds(ctx, viewer._id)
      : new Set<Id<'users'>>();

    const rows = await ctx.db
      .query('seasonPicks')
      .withIndex('by_season', (q) => q.eq('season', target.season))
      .take(MAX_SEASON_PICKS_ON_BOARD);

    const entries: Array<{
      userId: Id<'users'>;
      username: string | null;
      avatarUrl: string | null;
      rank: number | null;
      topFive: Id<'drivers'>[];
      teammatePicks: TeammatePick[];
      score: SeasonPickScore | null;
      submittedAt: number;
    }> = [];
    for (const row of rows) {
      if (hidden.has(row.userId)) {
        continue;
      }
      const user = await ctx.db.get(row.userId);
      if (!user || user.deletingAt) {
        continue;
      }
      entries.push({
        userId: row.userId,
        username: user.username ?? null,
        avatarUrl: user.avatarUrl ?? null,
        rank: null,
        topFive: row.topFive,
        teammatePicks: row.teammatePicks,
        score: order ? scoreSeasonPick(row, order) : null,
        submittedAt: row.submittedAt,
      });
    }

    entries.sort(
      (a, b) =>
        (b.score?.points ?? 0) - (a.score?.points ?? 0) ||
        a.submittedAt - b.submittedAt,
    );
    if (order) {
      entries.forEach((entry, index) => {
        const previous = entries[index - 1];
        entry.rank =
          previous && previous.score?.points === entry.score?.points
            ? previous.rank
            : index + 1;
      });
    }

    return {
      ...target,
      isLocked,
      hasResults: order !== null,
      isFinal:
        order !== null &&
        table.roundsTotal > 0 &&
        table.roundsScored >= table.roundsTotal,
      roundsScored: table.roundsScored,
      roundsTotal: table.roundsTotal,
      entries: entries.map(({ submittedAt: _submittedAt, ...entry }) => entry),
    };
  },
});
