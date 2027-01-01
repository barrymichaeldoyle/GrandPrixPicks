import { followedH2HPick } from '@grandprixpicks/shared/h2hInference';
import { ConvexError, v } from 'convex/values';

import type { Doc, Id } from './_generated/dataModel';
import type { MutationCtx, QueryCtx } from './_generated/server';
import { mutation, query } from './_generated/server';
import { getOrCreateViewer, getViewer, requireViewer } from './lib/auth';
import { resolvePlayer, resolvePlayerOrNull } from './lib/familyPlayers';
import {
  isRaceAcceptingPredictions,
  loadNextUpcomingRace,
} from './lib/calendarRaces';
import { recordFirstWeekendTopFive, recordRandomTopFive } from './defaultPicks';
import { getRaceLeaderboardForViewer } from './leaderboards';
import { loadStintsForSeason, rosterForRound } from './lib/lineups';
import { isOwnPick } from './lib/ownPicks';
import { sessionTypeValidator } from './lib/validators';

type SessionType = 'quali' | 'sprint_quali' | 'sprint' | 'race';

export function shouldQueueIncompleteH2HNudge(params: {
  raceStatus: string;
  requiredSessionCount: number;
  preSessionCount: number;
  postSessionCount: number;
  alreadyQueued: boolean;
}): boolean {
  return (
    params.raceStatus === 'upcoming' &&
    !params.alreadyQueued &&
    params.preSessionCount < params.requiredSessionCount &&
    params.postSessionCount === params.requiredSessionCount
  );
}

type BreakdownItem = {
  driverId: Id<'drivers'>;
  predictedPosition: number;
  actualPosition?: number;
  points: number;
};

export const myPredictionHistory = query({
  args: {},
  handler: async (ctx) => {
    const viewer = await getViewer(ctx);
    if (!viewer) {
      return [];
    }

    const predictions = [];
    for await (const prediction of ctx.db
      .query('predictions')
      .withIndex('by_user', (q) => q.eq('userId', viewer._id))) {
      predictions.push(prediction);
    }

    // Get all drivers for lookups
    const allDrivers = await ctx.db
      .query('drivers')
      .withIndex('by_code')
      .take(30);
    const driverMap = new Map(allDrivers.map((d) => [d._id, d]));

    // Group predictions by raceId
    const byRace = new Map<Id<'races'>, Array<(typeof predictions)[0]>>();
    for (const pred of predictions) {
      const existing = byRace.get(pred.raceId) ?? [];
      existing.push(pred);
      byRace.set(pred.raceId, existing);
    }

    // Build weekend summaries
    const weekends = await Promise.all(
      Array.from(byRace.entries()).map(async ([raceId, weekendPredictions]) => {
        const race = await ctx.db.get(raceId);
        if (!race) {
          return null;
        }

        // Get all scores for this race weekend
        const scores = await ctx.db
          .query('scores')
          .withIndex('by_user_race_session', (q) =>
            q.eq('userId', viewer._id).eq('raceId', raceId),
          )
          .take(8);

        // Build session predictions map
        const sessions: Record<
          SessionType,
          {
            picks: Array<{ driverId: Id<'drivers'>; code: string }>;
            points: number | null;
            breakdown: Array<BreakdownItem> | null;
            submittedAt: number;
            /** Written at the lock from default picks, not saved by the player. */
            isDefault: boolean;
          } | null
        > = {
          quali: null,
          sprint_quali: null,
          sprint: null,
          race: null,
        };

        for (const pred of weekendPredictions) {
          const sessionType = pred.sessionType;
          const score = scores.find((s) => s.sessionType === sessionType);

          sessions[sessionType] = {
            picks: pred.picks.map((driverId) => ({
              driverId,
              code: driverMap.get(driverId)?.code ?? '???',
            })),
            points: score?.points ?? null,
            breakdown: score?.breakdown ?? null,
            submittedAt: pred.submittedAt,
            isDefault: !isOwnPick(pred),
          };
        }

        // Calculate total points for weekend
        const totalPoints = Object.values(sessions).reduce(
          (sum, s) => sum + (s?.points ?? 0),
          0,
        );

        const weekendLeaderboard =
          scores.length > 0
            ? await getRaceLeaderboardForViewer(ctx, { raceId }, race)
            : null;
        const weekendEntry = weekendLeaderboard?.entries.find(
          (entry) => entry.userId === viewer._id,
        );

        // Get latest submission time
        const latestSubmission = Math.max(
          ...weekendPredictions.map((p) => p.submittedAt),
        );

        return {
          raceId,
          raceSlug: race.slug,
          raceName: race.name,
          raceRound: race.round,
          raceStatus: race.status,
          raceDate: race.raceStartAt,
          hasSprint: race.hasSprint ?? false,
          sessions,
          totalPoints,
          hasScores: scores.length > 0,
          top5Rank: weekendEntry?.rank ?? null,
          top5FieldSize: weekendLeaderboard?.entries.length ?? 0,
          submittedAt: latestSubmission,
        };
      }),
    );

    // Filter nulls and sort by race date descending
    return weekends
      .filter((w): w is NonNullable<typeof w> => w !== null)
      .sort((a, b) => b.raceDate - a.raceDate);
  },
});

/**
 * The body of {@link getUserPredictionHistory}, callable from another query.
 * Used by profile pages. The dashboard uses `loadLatestScoredWeekend` to
 * avoid rebuilding every historical leaderboard for its latest-result card.
 */
export async function loadUserPredictionHistory(
  ctx: QueryCtx,
  args: { userId: Id<'users'> },
) {
  {
    const viewer = await getViewer(ctx);
    const isOwner = viewer ? viewer._id === args.userId : false;

    const predictions = [];
    for await (const prediction of ctx.db
      .query('predictions')
      .withIndex('by_user', (q) => q.eq('userId', args.userId))) {
      predictions.push(prediction);
    }

    const allDrivers = await ctx.db
      .query('drivers')
      .withIndex('by_code')
      .take(30);
    const driverMap = new Map(allDrivers.map((d) => [d._id, d]));

    const byRace = new Map<Id<'races'>, Array<(typeof predictions)[0]>>();
    for (const pred of predictions) {
      const existing = byRace.get(pred.raceId) ?? [];
      existing.push(pred);
      byRace.set(pred.raceId, existing);
    }

    const now = isOwner ? 0 : Date.now();

    const weekends = await Promise.all(
      Array.from(byRace.entries()).map(async ([raceId, weekendPredictions]) => {
        const race = await ctx.db.get(raceId);
        if (!race) {
          return null;
        }

        const scores = await ctx.db
          .query('scores')
          .withIndex('by_user_race_session', (q) =>
            q.eq('userId', args.userId).eq('raceId', raceId),
          )
          .take(8);

        const lockTimes: Record<SessionType, number | undefined> = {
          quali: race.qualiLockAt,
          sprint_quali: race.sprintQualiLockAt,
          sprint: race.sprintLockAt,
          race: race.predictionLockAt,
        };

        const sessions: Record<
          SessionType,
          {
            picks: Array<{ driverId: Id<'drivers'>; code: string }>;
            points: number | null;
            breakdown: Array<BreakdownItem> | null;
            submittedAt: number;
            isHidden: boolean;
            /** Written at the lock from default picks, not saved by the player. */
            isDefault: boolean;
          } | null
        > = {
          quali: null,
          sprint_quali: null,
          sprint: null,
          race: null,
        };

        for (const pred of weekendPredictions) {
          const sessionType = pred.sessionType;
          const score = scores.find((s) => s.sessionType === sessionType);
          const lockTime = lockTimes[sessionType];
          const isLocked = lockTime != null && now >= lockTime;

          if (!isOwner && !isLocked) {
            // Visitors before lock only learn that picks exist and are hidden.
            // Do not leak the exact submission time (participation metadata).
            sessions[sessionType] = {
              picks: [],
              points: null,
              breakdown: null,
              submittedAt: 0,
              isHidden: true,
              isDefault: false,
            };
          } else {
            sessions[sessionType] = {
              picks: pred.picks.map((driverId) => ({
                driverId,
                code: driverMap.get(driverId)?.code ?? '???',
              })),
              points: score?.points ?? null,
              breakdown: score?.breakdown ?? null,
              submittedAt: pred.submittedAt,
              isHidden: false,
              isDefault: !isOwnPick(pred),
            };
          }
        }

        const totalPoints = Object.values(sessions).reduce(
          (sum, s) => sum + (s?.points ?? 0),
          0,
        );

        const weekendLeaderboard =
          scores.length > 0
            ? await getRaceLeaderboardForViewer(ctx, { raceId }, race)
            : null;
        const weekendEntry = weekendLeaderboard?.entries.find(
          (entry) => entry.userId === args.userId,
        );

        // Only surface submission times for sessions the viewer is allowed to
        // see (own picks, or locked). Hidden sessions carry submittedAt: 0.
        const visibleSubmissions = Object.values(sessions)
          .map((s) => (s && !s.isHidden ? s.submittedAt : 0))
          .filter((t) => t > 0);
        const latestSubmission =
          visibleSubmissions.length > 0 ? Math.max(...visibleSubmissions) : 0;

        return {
          raceId,
          raceSlug: race.slug,
          raceName: race.name,
          raceRound: race.round,
          raceStatus: race.status,
          raceDate: race.raceStartAt,
          hasSprint: race.hasSprint ?? false,
          sessions,
          totalPoints,
          hasScores: scores.length > 0,
          top5Rank: weekendEntry?.rank ?? null,
          top5FieldSize: weekendLeaderboard?.entries.length ?? 0,
          submittedAt: latestSubmission,
        };
      }),
    );

    return weekends
      .filter((w): w is NonNullable<typeof w> => w !== null)
      .sort((a, b) => b.raceDate - a.raceDate);
  }
}

export const getUserPredictionHistory = query({
  args: { userId: v.id('users') },
  handler: async (ctx, args) => await loadUserPredictionHistory(ctx, args),
});

const latestScoredWeekendValidator = v.union(
  v.null(),
  v.object({
    raceId: v.id('races'),
    raceSlug: v.string(),
    raceName: v.string(),
    totalPoints: v.number(),
    top5Rank: v.union(v.number(), v.null()),
    top5FieldSize: v.number(),
  }),
);

/** The dashboard needs one result, rather than every pick and historical board. */
export async function loadLatestScoredWeekend(
  ctx: QueryCtx,
  userId: Id<'users'>,
) {
  const scoresByRace = new Map<Id<'races'>, Array<Doc<'scores'>>>();
  for await (const score of ctx.db
    .query('scores')
    .withIndex('by_user', (q) => q.eq('userId', userId))) {
    const raceScores = scoresByRace.get(score.raceId) ?? [];
    raceScores.push(score);
    scoresByRace.set(score.raceId, raceScores);
  }
  const races = await Promise.all(
    [...scoresByRace.keys()].map((raceId) => ctx.db.get('races', raceId)),
  );
  const candidates = races
    .filter((race): race is Doc<'races'> => race !== null)
    .sort((a, b) => b.raceStartAt - a.raceStartAt);
  for (const race of candidates) {
    // Preserve history's definition of participation, including zero-point
    // scores and old scores whose prediction was removed.
    const predictions = await ctx.db
      .query('predictions')
      .withIndex('by_user_race_session', (q) =>
        q.eq('userId', userId).eq('raceId', race._id),
      )
      .take(8);
    if (predictions.length === 0) {
      continue;
    }
    const predictedSessions = new Set(
      predictions.map((prediction) => prediction.sessionType),
    );
    const board = await getRaceLeaderboardForViewer(
      ctx,
      { raceId: race._id },
      race,
    );
    return {
      raceId: race._id,
      raceSlug: race.slug,
      raceName: race.name,
      totalPoints: (scoresByRace.get(race._id) ?? [])
        .filter((score) => predictedSessions.has(score.sessionType))
        .reduce((total, score) => total + score.points, 0),
      top5Rank:
        board.entries.find((entry) => entry.userId === userId)?.rank ?? null,
      top5FieldSize: board.entries.length,
    };
  }
  return null;
}

export const getMyLatestScoredWeekend = query({
  args: {},
  returns: latestScoredWeekendValidator,
  handler: async (ctx) => {
    const viewer = await getViewer(ctx);
    return viewer ? await loadLatestScoredWeekend(ctx, viewer._id) : null;
  },
});

function assertFiveUnique(ids: Array<string>) {
  if (ids.length !== 5) {
    throw new ConvexError('Pick exactly 5 drivers');
  }
  const set = new Set(ids);
  if (set.size !== 5) {
    throw new ConvexError('Picks must be unique (no duplicates)');
  }
}

export const myPredictionForRace = query({
  args: {
    raceId: v.id('races'),
    sessionType: v.optional(sessionTypeValidator),
  },
  handler: async (ctx, args) => {
    // Don't throw if user doesn't exist yet - they may be newly signed in
    // and won't have a Convex user record until their first mutation
    const viewer = await getViewer(ctx);
    if (!viewer) {
      return null;
    }

    const sessionType = args.sessionType ?? 'race';

    return await ctx.db
      .query('predictions')
      .withIndex('by_user_race_session', (q) =>
        q
          .eq('userId', viewer._id)
          .eq('raceId', args.raceId)
          .eq('sessionType', sessionType),
      )
      .unique();
  },
});

/** Get all predictions for a weekend (all session types) */
/**
 * The body of {@link myWeekendPredictions}, callable from another query, so
 * `home.getDashboardPageData` returns this exact value rather than a second
 * implementation of it. See {@link loadCurrentWeekend} for why that matters:
 * the dashboard seeds its cache from the aggregate under this query's key.
 */
export async function loadMyWeekendPredictions(
  ctx: QueryCtx,
  args: { raceId: Id<'races'>; playerId?: Id<'users'> },
) {
  {
    const player = await resolvePlayerOrNull(
      ctx,
      await getViewer(ctx),
      args.playerId,
    );
    if (!player) {
      return null;
    }

    const race = await ctx.db.get(args.raceId);
    if (!race) {
      return null;
    }

    // Get all predictions for this race weekend (query prefix of compound index)
    const allPredictions = await ctx.db
      .query('predictions')
      .withIndex('by_user_race_session', (q) =>
        q.eq('userId', player._id).eq('raceId', args.raceId),
      )
      .take(8);

    // Group by session type
    const bySession: Record<SessionType, Array<Id<'drivers'>> | null> = {
      quali: null,
      sprint_quali: null,
      sprint: null,
      race: null,
    };

    const defaultSessions: SessionType[] = [];
    for (const pred of allPredictions) {
      bySession[pred.sessionType] = pred.picks;
      if (!isOwnPick(pred)) {
        defaultSessions.push(pred.sessionType);
      }
    }

    return {
      hasSprint: race.hasSprint ?? false,
      predictions: bySession,
      /**
       * Sessions whose Top 5 was written at the lock from the viewer's
       * default picks (`defaultPicks.ts`) rather than saved by them.
       */
      defaultSessions,
    };
  }
}

export const myWeekendPredictions = query({
  args: { raceId: v.id('races'), playerId: v.optional(v.id('users')) },
  handler: async (ctx, args) => await loadMyWeekendPredictions(ctx, args),
});

/**
 * The viewer's Top 5 for each session of a weekend as driver codes, in slot
 * order. Null for a guest, and per session where nothing was picked.
 *
 * For a surface that marks the viewer's picks on a classification it did not
 * build from the roster. A practice row is keyed by OpenF1's car number and a
 * three-letter code, not a driver id, so {@link myWeekendPredictions} alone
 * would need the round's whole roster fetched beside it just to translate.
 */
export const myWeekendPickCodes = query({
  args: { raceId: v.id('races') },
  handler: async (ctx, args) => {
    const weekend = await loadMyWeekendPredictions(ctx, args);
    if (!weekend) {
      return null;
    }
    const codeById = new Map<Id<'drivers'>, string | null>();
    for (const picks of Object.values(weekend.predictions)) {
      for (const driverId of picks ?? []) {
        if (!codeById.has(driverId)) {
          codeById.set(driverId, (await ctx.db.get(driverId))?.code ?? null);
        }
      }
    }
    // A slot keeps its place even if its driver is gone: slot 3 is still
    // slot 3.
    function codes(picks: Array<Id<'drivers'>> | null) {
      return picks
        ? picks.map((driverId) => codeById.get(driverId) ?? null)
        : null;
    }
    return {
      quali: codes(weekend.predictions.quali),
      sprint_quali: codes(weekend.predictions.sprint_quali),
      sprint: codes(weekend.predictions.sprint),
      race: codes(weekend.predictions.race),
    };
  },
});

/**
 * Submit prediction for a specific session, or cascade to all sessions.
 *
 * - If sessionType is provided: only update that specific session
 * - If sessionType is omitted: cascade to all applicable sessions (quali, sprint*, race)
 */
export const submitPrediction = mutation({
  args: {
    raceId: v.id('races'),
    /** A family player the viewer manages. Omitted: the viewer. */
    playerId: v.optional(v.id('users')),
    picks: v.array(v.id('drivers')),
    sessionType: v.optional(sessionTypeValidator),
  },
  handler: async (ctx, args) => {
    const player = await resolvePlayer(
      ctx,
      requireViewer(await getOrCreateViewer(ctx)),
      args.playerId,
    );
    const race = await ctx.db.get(args.raceId);

    if (!race) {
      throw new ConvexError('Race not found');
    }

    const now = Date.now();
    const nextRace = await loadNextUpcomingRace(ctx, now);

    if (!isRaceAcceptingPredictions(race, nextRace, now)) {
      throw new ConvexError(
        'Predictions are only open for the next upcoming race',
      );
    }

    assertFiveUnique(args.picks.map((id) => id));

    // Determine which sessions to update
    const sessionsToUpdate: Array<SessionType> = args.sessionType
      ? [args.sessionType]
      : race.hasSprint
        ? ['quali', 'sprint_quali', 'sprint', 'race']
        : ['quali', 'race'];

    // Check lock times for each session
    const lockTimes: Record<SessionType, number | undefined> = {
      quali: race.qualiLockAt,
      sprint_quali: race.sprintQualiLockAt,
      sprint: race.sprintLockAt,
      race: race.predictionLockAt,
    };

    const results: Array<Id<'predictions'>> = [];

    for (const sessionType of sessionsToUpdate) {
      const lockTime = lockTimes[sessionType];

      // Skip if session is locked (but don't fail - other sessions may still be open)
      if (lockTime && now >= lockTime) {
        if (args.sessionType) {
          // If user specifically requested this session, throw error
          throw new ConvexError(`Predictions are locked for ${sessionType}`);
        }
        // Otherwise skip silently (cascade mode)
        continue;
      }

      // Find existing prediction for this session
      const existing = await ctx.db
        .query('predictions')
        .withIndex('by_user_race_session', (q) =>
          q
            .eq('userId', player._id)
            .eq('raceId', args.raceId)
            .eq('sessionType', sessionType),
        )
        .unique();

      if (existing) {
        await followTopFiveInH2H(ctx, {
          userId: player._id,
          raceId: args.raceId,
          sessionType,
          previousTopFive: existing.picks,
          nextTopFive: args.picks,
          now,
        });
        await ctx.db.patch(existing._id, {
          picks: args.picks,
          updatedAt: now,
        });
        results.push(existing._id);
      } else {
        const id = await ctx.db.insert('predictions', {
          userId: player._id,
          raceId: args.raceId,
          sessionType,
          picks: args.picks,
          submittedAt: now,
          updatedAt: now,
        });
        results.push(id);
      }
    }

    if (results.length === 0) {
      throw new ConvexError('All sessions are locked for this race');
    }

    // The first Top 5 saved in a season becomes the default when there is
    // none. A no-op before DEFAULT_PICKS_FIRST_SEASON and once one exists.
    await recordFirstWeekendTopFive(ctx, {
      userId: player._id,
      race,
      picks: args.picks,
      now,
    });

    return results[0]; // Return first created/updated prediction ID
  },
});

/**
 * Moves the session's duel picks that were following the old Top 5 onto the
 * new one.
 *
 * The pickers fill every duel a Top 5 answers, so most saved duel picks are
 * just that Top 5 restated. When it changes they should change with it, or a
 * player who swaps a driver out on Saturday is left backing them in a duel
 * they never chose. A hedge (a pick against the old Top 5) is the player's own
 * call and is never touched; see `followedH2HPick`.
 */
async function followTopFiveInH2H(
  ctx: MutationCtx,
  params: {
    userId: Id<'users'>;
    raceId: Id<'races'>;
    sessionType: SessionType;
    previousTopFive: ReadonlyArray<Id<'drivers'>>;
    nextTopFive: ReadonlyArray<Id<'drivers'>>;
    now: number;
  },
) {
  const h2hPicks = await ctx.db
    .query('h2hPredictions')
    .withIndex('by_user_race_session', (q) =>
      q
        .eq('userId', params.userId)
        .eq('raceId', params.raceId)
        .eq('sessionType', params.sessionType),
    )
    .take(32);

  for (const pick of h2hPicks) {
    const matchup = await ctx.db.get(pick.matchupId);
    if (!matchup) {
      continue;
    }
    const next = followedH2HPick({
      driver1Id: matchup.driver1Id,
      driver2Id: matchup.driver2Id,
      savedWinnerId: pick.predictedWinnerId,
      previousTopFive: params.previousTopFive,
      nextTopFive: params.nextTopFive,
    });
    if (next !== null) {
      await ctx.db.patch(pick._id, {
        predictedWinnerId: next,
        updatedAt: params.now,
      });
    }
  }
}

function shuffleArray<T>(array: Array<T>): Array<T> {
  const shuffled = [...array];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}

/**
 * Randomize predictions for all sessions in one transaction.
 * Each session gets a different random top-5.
 */
export const randomizePredictions = mutation({
  args: {
    raceId: v.id('races'),
    playerId: v.optional(v.id('users')),
  },
  handler: async (ctx, args) => {
    const player = await resolvePlayer(
      ctx,
      requireViewer(await getOrCreateViewer(ctx)),
      args.playerId,
    );
    const race = await ctx.db.get(args.raceId);

    if (!race) {
      throw new ConvexError('Race not found');
    }

    const now = Date.now();
    const nextRace = await loadNextUpcomingRace(ctx, now);

    if (!isRaceAcceptingPredictions(race, nextRace, now)) {
      throw new ConvexError(
        'Predictions are only open for the next upcoming race',
      );
    }

    // Only drivers in a car this round: the table keeps everyone who has raced.
    const driverIds = rosterForRound(
      await ctx.db.query('drivers').withIndex('by_code').take(60),
      await loadStintsForSeason(ctx, race.season),
      race.round,
    ).map((driver) => driver._id);

    const sessions: Array<SessionType> = race.hasSprint
      ? ['sprint_quali', 'sprint', 'quali', 'race']
      : ['quali', 'race'];

    const lockTimes: Record<SessionType, number | undefined> = {
      quali: race.qualiLockAt,
      sprint_quali: race.sprintQualiLockAt,
      sprint: race.sprintLockAt,
      race: race.predictionLockAt,
    };

    const results: Array<Id<'predictions'>> = [];
    let firstDraw: Id<'drivers'>[] | null = null;

    for (const sessionType of sessions) {
      const lockTime = lockTimes[sessionType];
      if (lockTime && now >= lockTime) {
        continue;
      }

      const picks = shuffleArray(driverIds).slice(0, 5);
      firstDraw ??= picks;

      const existing = await ctx.db
        .query('predictions')
        .withIndex('by_user_race_session', (q) =>
          q
            .eq('userId', player._id)
            .eq('raceId', args.raceId)
            .eq('sessionType', sessionType),
        )
        .unique();

      if (existing) {
        await ctx.db.patch(existing._id, { picks, updatedAt: now });
        results.push(existing._id);
      } else {
        const id = await ctx.db.insert('predictions', {
          userId: player._id,
          raceId: args.raceId,
          sessionType,
          picks,
          submittedAt: now,
          updatedAt: now,
        });
        results.push(id);
      }
    }

    if (results.length === 0) {
      throw new ConvexError('All sessions are locked for this race');
    }

    if (firstDraw) {
      await recordRandomTopFive(ctx, {
        userId: player._id,
        race,
        picks: firstDraw,
        now,
      });
    }

    return results;
  },
});
