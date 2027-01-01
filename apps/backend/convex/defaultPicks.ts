import {
  DEFAULT_PICKS_FIRST_SEASON,
  defaultPicksApplyTo,
} from '@grandprixpicks/shared/seasonPicks';
import { impliedH2HWinner } from '@grandprixpicks/shared/h2hInference';
import type { SessionType } from '@grandprixpicks/shared/sessions';
import { ConvexError, v } from 'convex/values';

import { internal } from './_generated/api';
import type { Doc, Id } from './_generated/dataModel';
import type { MutationCtx, QueryCtx } from './_generated/server';
import { internalMutation, mutation, query } from './_generated/server';
import { getOrCreateViewer, getViewer, requireViewer } from './lib/auth';
import { isSessionLockedAt } from './feed';
import { coversRound } from './lib/lineups';
import { getCurrentSeason } from './lib/season';
import {
  loadDeclaredPairings,
  resolveDuelDefault,
  type TeammatePick,
  validatePicksAgainstGrid,
} from './lib/seasonPicks';
import {
  defaultPicksSourceValidator,
  teammateChoiceValidator,
  teammatePickValidator,
} from './lib/seasonPicksValidators';
import { sessionTypeValidator } from './lib/validators';
import { isOwnPick } from './lib/ownPicks';
import {
  MAX_H2H_PREDICTIONS_PER_RACE,
  MAX_MATCHUP_ROWS_PER_SEASON,
  MAX_TOP5_PREDICTIONS_PER_RACE,
} from './lib/pickLimits';

/**
 * Default picks: one standing Top 5 and set of duel picks per player per
 * season, filling whatever the player has not picked in a session by the time
 * it locks. `docs/season-picks.md` is the behaviour; this module owns it.
 *
 * Nothing here runs for a season before `DEFAULT_PICKS_FIRST_SEASON`
 * (`@grandprixpicks/shared/seasonPicks`): no default is created from a 2026
 * pick and no 2026 lock applies one.
 */

/** Players handled per transaction when a lock applies defaults. */
const APPLY_BATCH_SIZE = 50;

// ───────────────────────── Shared helpers ─────────────────────────

/**
 * Whether a lock writes these defaults' Top 5: only a full five. Duels apply
 * either way.
 */
export function defaultAppliesTopFive(
  defaults: Pick<Doc<'defaultPicks'>, 'topFive'>,
): boolean {
  return defaults.topFive.length === 5;
}

export async function loadDefaultPicks(
  ctx: Pick<QueryCtx, 'db'>,
  userId: Id<'users'>,
  season: number,
): Promise<Doc<'defaultPicks'> | null> {
  return await ctx.db
    .query('defaultPicks')
    .withIndex('by_user_season', (q) =>
      q.eq('userId', userId).eq('season', season),
    )
    .unique();
}

/**
 * Keep a player's default in step with their season picks while those are
 * still editable (only `seasonPicks.saveMySeasonPicks` calls this, and it
 * refuses after the lock).
 *
 * The default mirrors the season picks until the player edits the default
 * directly: a default made automatically (`season_picks`, `first_weekend` or `random`)
 * is replaced by the season picks; a `manual` one is the player's own call and
 * is never touched. After the lock the season picks are frozen, so the two
 * only ever diverge by the player's own edits to the default.
 */
export async function syncDefaultFromSeasonPicks(
  ctx: MutationCtx,
  params: {
    userId: Id<'users'>;
    season: number;
    topFive: Id<'drivers'>[];
    teammatePicks: TeammatePick[];
    now: number;
  },
): Promise<void> {
  if (!defaultPicksApplyTo(params.season)) {
    return;
  }
  const existing = await loadDefaultPicks(ctx, params.userId, params.season);
  if (existing?.source === 'manual') {
    return;
  }
  const fields = {
    topFive: params.topFive,
    duels: params.teammatePicks,
    source: 'season_picks' as const,
    updatedAt: params.now,
  };
  if (existing) {
    await ctx.db.patch(existing._id, fields);
    return;
  }
  await ctx.db.insert('defaultPicks', {
    userId: params.userId,
    season: params.season,
    ...fields,
    createdAt: params.now,
  });
}

/**
 * The first Top 5 a player saves in a season becomes their default, when they
 * have none (no season picks) or only a random draw. Called by `predictions.submitPrediction` after
 * it saves. A later weekend never changes an existing default: a one-off punt
 * on a wet race must not become the standing pick.
 */
export async function recordFirstWeekendTopFive(
  ctx: MutationCtx,
  params: {
    userId: Id<'users'>;
    race: Pick<Doc<'races'>, 'season'>;
    picks: Id<'drivers'>[];
    now: number;
  },
): Promise<void> {
  if (!defaultPicksApplyTo(params.race.season)) {
    return;
  }
  const existing = await loadDefaultPicks(
    ctx,
    params.userId,
    params.race.season,
  );
  if (existing?.source === 'random') {
    await ctx.db.patch(existing._id, {
      topFive: params.picks,
      duels: [],
      source: 'first_weekend',
      updatedAt: params.now,
    });
    return;
  }
  if (existing) {
    return;
  }
  await ctx.db.insert('defaultPicks', {
    userId: params.userId,
    season: params.race.season,
    topFive: params.picks,
    duels: [],
    source: 'first_weekend',
    createdAt: params.now,
    updatedAt: params.now,
  });
}

/**
 * A random draw stands in as the default of a player who has none, so missing
 * a weekend does not leave them on zero. The first Top 5 they pick themselves
 * replaces it ({@link recordFirstWeekendTopFive}).
 */
export async function recordRandomTopFive(
  ctx: MutationCtx,
  params: {
    userId: Id<'users'>;
    race: Pick<Doc<'races'>, 'season'>;
    picks: Id<'drivers'>[];
    now: number;
  },
): Promise<void> {
  if (
    !defaultPicksApplyTo(params.race.season) ||
    (await loadDefaultPicks(ctx, params.userId, params.race.season))
  ) {
    return;
  }
  await ctx.db.insert('defaultPicks', {
    userId: params.userId,
    season: params.race.season,
    topFive: params.picks,
    duels: [],
    source: 'random',
    createdAt: params.now,
    updatedAt: params.now,
  });
}

/**
 * The first duel picks a player saves in a season fill their default's duels,
 * when the default was made from their first weekend Top 5 (or a random draw)
 * and has no duels
 * yet. Called by `h2h.submitH2HPredictions` after it saves. Only that first
 * save counts: once a default has duels, later weekends leave it alone.
 *
 * It is the first time they picked in full, so the default takes that
 * weekend's Top 5 as well: an earlier weekend with only a Top 5 stood in until
 * now, and the two halves must come from the same card.
 */
export async function recordFirstWeekendDuels(
  ctx: MutationCtx,
  params: {
    userId: Id<'users'>;
    race: Pick<Doc<'races'>, '_id' | 'season'>;
    /** The sessions this save wrote, in weekend order. */
    sessionTypes: SessionType[];
    /** Drawn by "Random team-mate picks": only ever completes a random default. */
    random: boolean;
    picks: Array<{
      matchup: Pick<Doc<'h2hMatchups'>, 'team' | 'driver1Id' | 'driver2Id'>;
      predictedWinnerId: Id<'drivers'>;
    }>;
    now: number;
  },
): Promise<void> {
  if (!defaultPicksApplyTo(params.race.season) || params.picks.length === 0) {
    return;
  }
  const existing = await loadDefaultPicks(
    ctx,
    params.userId,
    params.race.season,
  );
  if (
    !existing ||
    !(
      existing.source === 'random' ||
      (existing.source === 'first_weekend' && !params.random)
    ) ||
    existing.duels.length > 0
  ) {
    return;
  }
  const duels: TeammatePick[] = [];
  const seen = new Set<string>();
  for (const { matchup, predictedWinnerId } of params.picks) {
    if (seen.has(matchup.team)) {
      continue;
    }
    seen.add(matchup.team);
    duels.push({
      team: matchup.team,
      driverId: predictedWinnerId,
      teammateId:
        predictedWinnerId === matchup.driver1Id
          ? matchup.driver2Id
          : matchup.driver1Id,
    });
  }
  const top5Rows = (
    await ctx.db
      .query('predictions')
      .withIndex('by_user_race_session', (q) =>
        q.eq('userId', params.userId).eq('raceId', params.race._id),
      )
      .take(MAX_TOP5_PREDICTIONS_PER_RACE)
  ).filter(isOwnPick);
  const sameCard = params.sessionTypes
    .map((sessionType) => top5Rows.find((r) => r.sessionType === sessionType))
    .find((row) => row !== undefined);
  await ctx.db.patch(existing._id, {
    topFive: sameCard?.picks ?? existing.topFive,
    duels,
    updatedAt: params.now,
  });
}

/**
 * The season default picks are read and edited for when the caller names none:
 * the season the calendar is in, but never one before default picks exist.
 */
async function resolveDefaultPicksSeason(
  ctx: Pick<QueryCtx, 'db'>,
  season: number | undefined,
): Promise<number> {
  return (
    season ?? Math.max(await getCurrentSeason(ctx), DEFAULT_PICKS_FIRST_SEASON)
  );
}

// ───────────────────────── Public API ─────────────────────────

const defaultPicksValidator = v.object({
  topFive: v.array(v.id('drivers')),
  duels: v.array(teammatePickValidator),
  source: defaultPicksSourceValidator,
  createdAt: v.number(),
  updatedAt: v.number(),
});

/**
 * The viewer's default picks for a season. Null for a guest. `defaultPicks` is
 * null when they have none yet; `appliesInSeason` is false for a season
 * default picks do not run in.
 */
export const getMyDefaultPicks = query({
  args: { season: v.optional(v.number()) },
  returns: v.union(
    v.null(),
    v.object({
      season: v.number(),
      appliesInSeason: v.boolean(),
      defaultPicks: v.union(v.null(), defaultPicksValidator),
    }),
  ),
  handler: async (ctx, args) => {
    const viewer = await getViewer(ctx);
    if (!viewer) {
      return null;
    }
    const season = await resolveDefaultPicksSeason(ctx, args.season);
    const row = await loadDefaultPicks(ctx, viewer._id, season);
    return {
      season,
      appliesInSeason: defaultPicksApplyTo(season),
      defaultPicks: row
        ? {
            topFive: row.topFive,
            duels: row.duels,
            source: row.source,
            createdAt: row.createdAt,
            updatedAt: row.updatedAt,
          }
        : null,
    };
  },
});

/**
 * Set the viewer's default picks. The only way a default changes after it is
 * made (apart from season picks while they are still open, see
 * {@link syncDefaultFromSeasonPicks}). Marks the default `manual`, so season
 * picks stop overwriting it. Never touches season picks.
 *
 * Validated against the season's declared grid, every round: a driver who
 * joins mid-season can be made a default. `duels` may leave teams out.
 * Affects sessions that lock after the save; a session already locked keeps
 * whatever it had.
 */
export const updateMyDefaultPicks = mutation({
  args: {
    season: v.optional(v.number()),
    topFive: v.array(v.id('drivers')),
    duels: v.array(teammateChoiceValidator),
  },
  returns: v.object({ season: v.number(), updatedAt: v.number() }),
  handler: async (ctx, args) => {
    const viewer = requireViewer(await getOrCreateViewer(ctx));
    const season = await resolveDefaultPicksSeason(ctx, args.season);
    if (!defaultPicksApplyTo(season)) {
      throw new ConvexError(`Default picks do not run in ${season}`);
    }
    const duels = validatePicksAgainstGrid(
      await loadDeclaredPairings(ctx, season),
      season,
      args.topFive,
      args.duels,
    );

    const now = Date.now();
    const existing = await loadDefaultPicks(ctx, viewer._id, season);
    const fields = {
      topFive: args.topFive,
      duels,
      source: 'manual' as const,
      updatedAt: now,
    };
    if (existing) {
      await ctx.db.patch(existing._id, fields);
    } else {
      await ctx.db.insert('defaultPicks', {
        userId: viewer._id,
        season,
        ...fields,
        createdAt: now,
      });
    }
    return { season, updatedAt: now };
  },
});

/**
 * The sessions of a race where the viewer's picks were written from their
 * default picks, for the picks and results UI to say so. Null for a guest.
 *
 * The same marker is on each stored row (`source: 'default'` on
 * `predictions` and `h2hPredictions`); this is the light way to read it for
 * one weekend without changing the shape of `h2h.myH2HPredictionsForRace`.
 */
export const getMyDefaultAppliedForRace = query({
  args: { raceId: v.id('races') },
  returns: v.union(
    v.null(),
    v.object({
      top5: v.array(sessionTypeValidator),
      h2h: v.array(sessionTypeValidator),
    }),
  ),
  handler: async (ctx, args) => {
    const viewer = await getViewer(ctx);
    if (!viewer) {
      return null;
    }
    return await loadDefaultAppliedSessions(ctx, viewer._id, args.raceId);
  },
});

/**
 * A session's duels count only when the player saved none of them: a set of
 * their own with one gap filled is still their picks.
 */
export async function loadDefaultAppliedSessions(
  ctx: Pick<QueryCtx, 'db'>,
  userId: Id<'users'>,
  raceId: Id<'races'>,
): Promise<{ top5: SessionType[]; h2h: SessionType[] }> {
  const [top5, h2h] = await Promise.all([
    ctx.db
      .query('predictions')
      .withIndex('by_user_race_session', (q) =>
        q.eq('userId', userId).eq('raceId', raceId),
      )
      .take(MAX_TOP5_PREDICTIONS_PER_RACE),
    ctx.db
      .query('h2hPredictions')
      .withIndex('by_user_race_session', (q) =>
        q.eq('userId', userId).eq('raceId', raceId),
      )
      .take(MAX_H2H_PREDICTIONS_PER_RACE),
  ]);
  const ownDuelSessions = new Set(
    h2h.filter(isOwnPick).map((row) => row.sessionType),
  );
  return {
    top5: top5.filter((row) => !isOwnPick(row)).map((row) => row.sessionType),
    h2h: [...new Set(h2h.map((row) => row.sessionType))].filter(
      (sessionType) => !ownDuelSessions.has(sessionType),
    ),
  };
}

// ───────────────────────── Applying at the lock ─────────────────────────

function sessionIsOnWeekend(
  race: Pick<Doc<'races'>, 'hasSprint'>,
  sessionType: SessionType,
): boolean {
  return (
    race.hasSprint === true ||
    (sessionType !== 'sprint' && sessionType !== 'sprint_quali')
  );
}

/**
 * Who a lock backs in a duel the player left open. Their own Top 5 for the
 * session speaks first, then their default duel, then the default Top 5, and
 * null when none of them has an answer.
 */
function fillDuel(
  matchup: Pick<Doc<'h2hMatchups'>, 'team' | 'driver1Id' | 'driver2Id'>,
  ownTopFive: Id<'drivers'>[] | null,
  defaults: Pick<Doc<'defaultPicks'>, 'topFive' | 'duels'>,
): Id<'drivers'> | null {
  function impliedBy(topFive: Id<'drivers'>[]) {
    return impliedH2HWinner(matchup.driver1Id, matchup.driver2Id, topFive);
  }
  const duel = defaults.duels.find((d) => d.team === matchup.team);
  return (
    (ownTopFive ? impliedBy(ownTopFive) : null) ??
    (duel ? resolveDuelDefault(duel, matchup) : null) ??
    impliedBy(defaults.topFive)
  );
}

/**
 * Fill what each player left unpicked in a session that has just locked, from
 * their own Top 5 there and their default picks.
 *
 * Scheduled by `inAppNotifications.notifyUsersSessionLocked`, the per-session
 * lock job. Runs only once the session's lock has passed, never before it:
 * a row written earlier would make an open session read as picked and
 * disable Save. Rows are marked `source: 'default'`.
 *
 * - Top 5: a player with any Top 5 row for the session is skipped. Otherwise
 *   the default Top 5 is written as saved, including a driver who is not on
 *   this round's grid (never drop a saved pick; that slot scores 0).
 * - Duels: each of this round's matchups the player has no row for is filled
 *   ({@link fillDuel}): from their own Top 5 for the session, then the default
 *   for its team, following the seat when one driver has changed
 *   (`resolveDuelDefault`), then the default Top 5. With no answer from any of
 *   them it is left unpicked. Duels the player saved are never touched.
 *
 * Idempotent: a second run finds the rows it wrote and skips those players.
 * Writes no notification, bell or feed event. Batched by player with a
 * scheduled continuation so it stays bounded as the player base grows.
 *
 * Also safe to run by hand after a missed lock job:
 *   npx convex run defaultPicks:applyDefaultPicksForSession '{"raceId":"…","sessionType":"quali"}'
 */
export const applyDefaultPicksForSession = internalMutation({
  args: {
    raceId: v.id('races'),
    sessionType: sessionTypeValidator,
    cursor: v.optional(v.union(v.string(), v.null())),
  },
  returns: v.object({
    status: v.union(
      v.literal('applied'),
      v.literal('not_applicable'),
      v.literal('not_locked'),
    ),
    top5Written: v.number(),
    h2hWritten: v.number(),
    continued: v.boolean(),
  }),
  handler: async (ctx, args) => {
    const none = { top5Written: 0, h2hWritten: 0, continued: false };
    const race = await ctx.db.get(args.raceId);
    if (
      !race ||
      race.status === 'cancelled' ||
      !defaultPicksApplyTo(race.season) ||
      !sessionIsOnWeekend(race, args.sessionType)
    ) {
      return { status: 'not_applicable' as const, ...none };
    }
    const now = Date.now();
    if (!isSessionLockedAt(race, args.sessionType, now)) {
      return { status: 'not_locked' as const, ...none };
    }

    const page = await ctx.db
      .query('defaultPicks')
      .withIndex('by_season', (q) => q.eq('season', race.season))
      .paginate({ numItems: APPLY_BATCH_SIZE, cursor: args.cursor ?? null });

    const matchups = (
      await ctx.db
        .query('h2hMatchups')
        .withIndex('by_season', (q) => q.eq('season', race.season))
        .take(MAX_MATCHUP_ROWS_PER_SEASON)
    ).filter((matchup) => coversRound(matchup, race.round));

    let top5Written = 0;
    let h2hWritten = 0;
    for (const defaults of page.page) {
      const user = await ctx.db.get(defaults.userId);
      if (!user || user.deletingAt) {
        continue;
      }

      const savedTop5 = await ctx.db
        .query('predictions')
        .withIndex('by_user_race_session', (q) =>
          q
            .eq('userId', defaults.userId)
            .eq('raceId', race._id)
            .eq('sessionType', args.sessionType),
        )
        .first();
      // Null when a default wrote it, so a second run fills the same way.
      const ownTopFive =
        savedTop5 && isOwnPick(savedTop5) ? savedTop5.picks : null;
      if (!savedTop5 && defaultAppliesTopFive(defaults)) {
        await ctx.db.insert('predictions', {
          userId: defaults.userId,
          raceId: race._id,
          sessionType: args.sessionType,
          picks: defaults.topFive,
          source: 'default',
          submittedAt: now,
          updatedAt: now,
        });
        top5Written++;
      }

      const savedDuels = await ctx.db
        .query('h2hPredictions')
        .withIndex('by_user_race_session', (q) =>
          q
            .eq('userId', defaults.userId)
            .eq('raceId', race._id)
            .eq('sessionType', args.sessionType),
        )
        .take(MAX_H2H_PREDICTIONS_PER_RACE);
      const savedMatchups = new Set(savedDuels.map((row) => row.matchupId));
      for (const matchup of matchups) {
        if (savedMatchups.has(matchup._id)) {
          continue;
        }
        const winner = fillDuel(matchup, ownTopFive, defaults);
        if (!winner) {
          continue;
        }
        await ctx.db.insert('h2hPredictions', {
          userId: defaults.userId,
          raceId: race._id,
          sessionType: args.sessionType,
          matchupId: matchup._id,
          predictedWinnerId: winner,
          source: 'default',
          submittedAt: now,
          updatedAt: now,
        });
        h2hWritten++;
      }
    }

    if (!page.isDone) {
      await ctx.scheduler.runAfter(
        0,
        internal.defaultPicks.applyDefaultPicksForSession,
        {
          raceId: args.raceId,
          sessionType: args.sessionType,
          cursor: page.continueCursor,
        },
      );
    }

    return {
      status: 'applied' as const,
      top5Written,
      h2hWritten,
      continued: !page.isDone,
    };
  },
});
