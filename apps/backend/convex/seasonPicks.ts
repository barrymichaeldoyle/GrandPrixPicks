import {
  defaultSeasonPicksSeason,
  SEASON_PICKS_ANNOUNCED_AT,
  seasonPicksAnnounced,
  seasonPicksLockAt,
  seasonPicksOpenAt,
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
  championshipOrder,
  loadDeclaredPairings,
  type ResolvedPairing,
  scoreSeasonPick,
  type SeasonPickScore,
  type TeammatePick,
  validatePicksAgainstGrid,
} from './lib/seasonPicks';
import {
  seasonPickScoreValidator,
  teammateChoiceValidator,
  teammatePickValidator,
} from './lib/seasonPicksValidators';
import { toPlayerColors, type PlayerColors } from './lib/userIdentity';
import { paintIdValidator, wornAccessoryValidator } from './lib/validators';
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
  return lockAt === null
    ? null
    : { season: resolved, lockAt, isLocked: now >= lockAt };
}

const picksValidator = v.object({
  topFive: v.array(v.id('drivers')),
  teammatePicks: v.array(teammatePickValidator),
  submittedAt: v.number(),
  updatedAt: v.number(),
});

/** A stored season pick as `picksValidator` returns it. */
function toPicksPayload(row: Doc<'seasonPicks'>) {
  return {
    topFive: row.topFive,
    teammatePicks: row.teammatePicks,
    submittedAt: row.submittedAt,
    updatedAt: row.updatedAt,
  };
}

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
 * Whether season picks and default picks are announced, when they are (or
 * were), and the season they are about, for a client that cannot read
 * `SEASON_PICKS_ANNOUNCED_AT` from its own bundle.
 *
 * The mobile app's binary only changes with a store release, so it asks here.
 * Reads no table and no viewer, so every client shares one cached answer; and
 * because a cached answer does not move with the clock, `announcedAt` and
 * `lockAt` come back too, for the client to compare with its own clock.
 */
export const getSeasonPicksStatus = query({
  args: {},
  returns: v.object({
    announced: v.boolean(),
    announcedAt: v.number(),
    season: v.union(v.number(), v.null()),
    lockAt: v.union(v.number(), v.null()),
    isLocked: v.boolean(),
  }),
  handler: async () => seasonPicksStatus(Date.now()),
});

/** The body of {@link getSeasonPicksStatus}, with the clock passed in for tests. */
export function seasonPicksStatus(
  now: number,
  announcedAt: number | null = SEASON_PICKS_ANNOUNCED_AT,
) {
  const target = resolveSeason(undefined, now);
  return {
    announced: seasonPicksAnnounced(now, announcedAt),
    // While the switch is off, a time no clock reaches: installed apps
    // compare this with the device clock, and must never pass it.
    announcedAt: announcedAt ?? Number.MAX_SAFE_INTEGER,
    season: target?.season ?? null,
    lockAt: target?.lockAt ?? null,
    isLocked: target?.isLocked ?? false,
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
  return { ...target, picks: row ? toPicksPayload(row) : null };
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
    if (target.isLocked) {
      throw new ConvexError('Season picks are locked');
    }
    const openAt = seasonPicksOpenAt(target.season);
    if (openAt !== null && now < openAt) {
      throw new ConvexError('Season picks are not open yet');
    }

    const teammatePicks = validatePicksAgainstGrid(
      pickGridPairings(
        await loadDeclaredPairings(ctx, target.season),
        'season_picks',
      ),
      target.season,
      args.topFive,
      args.teammatePicks,
    );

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
          helmetColor: v.optional(paintIdValidator),
          carColor: v.optional(paintIdValidator),
          accessory: wornAccessoryValidator,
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
    const empty = {
      ...target,
      hasResults: false,
      isFinal: false,
      roundsScored: 0,
      roundsTotal: 0,
      entries: [],
    };
    if (!target.isLocked) {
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

    const entries: Array<
      PlayerColors & {
        userId: Id<'users'>;
        username: string | null;
        avatarUrl: string | null;
        rank: number | null;
        topFive: Id<'drivers'>[];
        teammatePicks: TeammatePick[];
        score: SeasonPickScore | null;
        submittedAt: number;
      }
    > = [];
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
        ...toPlayerColors(user),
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
