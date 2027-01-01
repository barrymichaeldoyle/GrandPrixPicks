import { ANONYMOUS_NAME } from '@grandprixpicks/shared/displayName';
import type { SessionType } from '@grandprixpicks/shared/sessions';
import { ConvexError, v } from 'convex/values';

import type { Doc, Id } from './_generated/dataModel';
import type { QueryCtx } from './_generated/server';
import { mutation, query } from './_generated/server';
import { recordFirstWeekendDuels } from './defaultPicks';
import { getOrCreateViewer, getViewer, requireViewer } from './lib/auth';
import { resolvePlayer, resolvePlayerOrNull } from './lib/familyPlayers';
import { hasOwnTop5ForRace, isOwnPick } from './lib/ownPicks';
import {
  MAX_H2H_PREDICTIONS_PER_RACE,
  MAX_MATCHUP_ROWS_PER_SEASON,
} from './lib/pickLimits';
import {
  isRaceAcceptingPredictions,
  loadNextUpcomingRace,
} from './lib/calendarRaces';
import { streamRankedLeaderboardRows } from './lib/leaderboard';
import { loadConstructorPoints } from './f1Standings';
import type { TeammateSessionOutcome } from './lib/teammateBattles';
import { coversRound, loadStintsForSeason, teamForRound } from './lib/lineups';
import {
  getCurrentSeason,
  getCurrentSeasonAndRound,
  getClassifiedSeason,
  getReportingSeason,
} from './lib/season';
import {
  emptyTally,
  sortByConstructorStanding,
  tallyTeammateBattles,
} from './lib/teammateBattles';
import { sessionTypeValidator } from './lib/validators';
import { toPlayerColors } from './lib/userIdentity';

function getWeekendSessions(hasSprint: boolean): Array<SessionType> {
  return hasSprint
    ? ['quali', 'sprint_quali', 'sprint', 'race']
    : ['quali', 'race'];
}

/** Whether a viewer may read another user's H2H picks for a session (owners always can). */
export function canViewH2HPicksForSession(params: {
  isOwner: boolean;
  lockTime: number | undefined;
  now: number;
}): boolean {
  if (params.isOwner) {
    return true;
  }
  const { lockTime, now } = params;
  return lockTime != null && now >= lockTime;
}

export function resolveH2HSessionsToUpdate(params: {
  hasSprint: boolean;
  requestedSessionType?: SessionType;
  hasExistingPredictionsForRace: boolean;
}): Array<SessionType> {
  const allSessions = getWeekendSessions(params.hasSprint);

  // First-time H2H submit should always seed the full weekend, even if
  // client sends a specific session.
  if (!params.hasExistingPredictionsForRace) {
    return allSessions;
  }

  if (params.requestedSessionType) {
    return [params.requestedSessionType];
  }

  return allSessions;
}

// ───────────────────────── Queries ─────────────────────────

/**
 * The team-mate matchups racing in a given round, with both drivers resolved.
 *
 * Round-scoped, not season-scoped: a mid-season swap retires one pairing and
 * opens another, and a race page must draw the pairing that was on track for
 * *its* round rather than whoever is in the car today.
 *
 * Shared with the landing page's SSR payload (`home.getHomePageData`) so a
 * visitor resuming at the team-mate step gets real duels in the server markup
 * instead of eleven skeleton boxes waiting on a websocket round trip.
 */
export async function loadMatchupsForSeason(
  ctx: QueryCtx,
  season: number,
  round: number,
  teamPoints?: ReadonlyMap<string, number>,
) {
  const rows = (
    await ctx.db
      .query('h2hMatchups')
      .withIndex('by_season', (q) => q.eq('season', season))
      .take(MAX_MATCHUP_ROWS_PER_SEASON)
  ).filter((matchup) => coversRound(matchup, round));

  // The index hands these back in insertion order, which is the order they
  // were seeded from TEAMMATE_PAIRINGS_2026 rather than any standing. Sorting
  // here is what lets the duel grid, the feed strip and the season records all
  // show the same order.
  const matchups = sortByConstructorStanding(
    rows,
    teamPoints ?? (await loadConstructorPoints(ctx, season)),
  );

  // A driver's team is read for THIS round, not from their driver row: after a
  // mid-season move that row names their new team, which would paint an old
  // round's duel in the wrong colours. Falling back to the row keeps a
  // deployment whose stints are not backfilled yet behaving as before.
  const stints = await loadStintsForSeason(ctx, season);

  return await Promise.all(
    matchups.map(async (m) => {
      const driver1 = await ctx.db.get(m.driver1Id);
      const driver2 = await ctx.db.get(m.driver2Id);
      return {
        _id: m._id,
        team: m.team,
        driver1: {
          _id: m.driver1Id,
          code: driver1?.code ?? '???',
          displayName: driver1?.displayName ?? 'Unknown',
          number: driver1?.number ?? null,
          team:
            teamForRound(stints, m.driver1Id, round) ?? driver1?.team ?? null,
          nationality: driver1?.nationality ?? null,
        },
        driver2: {
          _id: m.driver2Id,
          code: driver2?.code ?? '???',
          displayName: driver2?.displayName ?? 'Unknown',
          number: driver2?.number ?? null,
          team:
            teamForRound(stints, m.driver2Id, round) ?? driver2?.team ?? null,
          nationality: driver2?.nationality ?? null,
        },
      };
    }),
  );
}

/**
 * Name kept from when pairings were season-scoped: Convex ships before the web
 * client does, so a rename would 404 for anyone mid-session during a deploy.
 * The added `round` arg is backwards compatible; omitting it answers for the
 * next race, which is what every pre-existing caller meant.
 */
export const getMatchupsForSeason = query({
  args: { season: v.optional(v.number()), round: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const current = await getCurrentSeasonAndRound(ctx);
    return await loadMatchupsForSeason(
      ctx,
      args.season ?? current.season,
      args.round ?? current.round,
    );
  },
});

/**
 * The body of {@link myH2HPredictionsForRace}, callable from another query.
 * Shared with `home.getDashboardPageData` for the reason given on
 * {@link loadCurrentWeekend}.
 */
export async function loadMyH2HPredictionsForRace(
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

    const predictions = await ctx.db
      .query('h2hPredictions')
      .withIndex('by_user_race_session', (q) =>
        q.eq('userId', player._id).eq('raceId', args.raceId),
      )
      .take(MAX_H2H_PREDICTIONS_PER_RACE);

    // Group by sessionType → { [matchupId]: predictedWinnerId }
    const bySession: Record<SessionType, Record<string, Id<'drivers'>> | null> =
      {
        quali: null,
        sprint_quali: null,
        sprint: null,
        race: null,
      };

    for (const pred of predictions) {
      if (!bySession[pred.sessionType]) {
        bySession[pred.sessionType] = {};
      }
      bySession[pred.sessionType]![pred.matchupId] = pred.predictedWinnerId;
    }

    return bySession;
  }
}

export const myH2HPredictionsForRace = query({
  args: { raceId: v.id('races'), playerId: v.optional(v.id('users')) },
  handler: async (ctx, args) => await loadMyH2HPredictionsForRace(ctx, args),
});

export const getH2HResultsForRace = query({
  args: {
    raceId: v.id('races'),
    sessionType: v.optional(sessionTypeValidator),
  },
  handler: async (ctx, args) => {
    const sessionType = args.sessionType ?? 'race';
    const race = await ctx.db.get(args.raceId);

    const results = await ctx.db
      .query('h2hResults')
      .withIndex('by_race_session', (q) =>
        q.eq('raceId', args.raceId).eq('sessionType', sessionType),
      )
      .take(16);

    if (results.length === 0) {
      return null;
    }

    const enriched = await Promise.all(
      results.map(async (r) => {
        const matchup = await ctx.db.get(r.matchupId);
        const winner = await ctx.db.get(r.winnerId);
        const driver1 = matchup ? await ctx.db.get(matchup.driver1Id) : null;
        const driver2 = matchup ? await ctx.db.get(matchup.driver2Id) : null;

        function enrichDriver(d: typeof driver1) {
          return d
            ? {
                _id: d._id,
                code: d.code,
                displayName: d.displayName,
                number: d.number ?? null,
                team: d.team ?? null,
                nationality: d.nationality ?? null,
              }
            : null;
        }

        return {
          matchupId: r.matchupId,
          team: matchup?.team ?? 'Unknown',
          winnerId: r.winnerId,
          winnerCode: winner?.code ?? '???',
          driver1: enrichDriver(driver1),
          driver2: enrichDriver(driver2),
        };
      }),
    );

    // Championship order, like every other duel view. The OG share card used to
    // sort this itself, which meant the card and the page could disagree.
    return sortByConstructorStanding(
      enriched,
      await loadConstructorPoints(
        ctx,
        race?.season ?? (await getCurrentSeason(ctx)),
      ),
    );
  },
});

export const getMyH2HScoreForRace = query({
  args: {
    raceId: v.id('races'),
    sessionType: v.optional(sessionTypeValidator),
  },
  handler: async (ctx, args) => {
    const viewer = await getViewer(ctx);
    if (!viewer) {
      return null;
    }

    const sessionType = args.sessionType ?? 'race';

    return await ctx.db
      .query('h2hScores')
      .withIndex('by_user_race_session', (q) =>
        q
          .eq('userId', viewer._id)
          .eq('raceId', args.raceId)
          .eq('sessionType', sessionType),
      )
      .unique();
  },
});

export const getMyH2HWeekendScore = query({
  args: { raceId: v.id('races') },
  handler: async (ctx, args) => {
    const viewer = await getViewer(ctx);
    if (!viewer) {
      return null;
    }

    const scores = [];
    for await (const score of ctx.db
      .query('h2hScores')
      .withIndex('by_user', (q) => q.eq('userId', viewer._id))) {
      scores.push(score);
    }

    const forRace = scores.filter((s) => s.raceId === args.raceId);

    if (forRace.length === 0) {
      return null;
    }

    const totalPoints = forRace.reduce((sum, s) => sum + s.points, 0);
    return { totalPoints };
  },
});

export const getH2HSeasonLeaderboard = query({
  args: {
    season: v.optional(v.number()),
    limit: v.optional(v.number()),
    offset: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const viewer = await getViewer(ctx);
    const season = args.season ?? (await getReportingSeason(ctx));
    const MAX_LIMIT = 100;
    const limit = Math.min(MAX_LIMIT, Math.max(1, args.limit ?? 50));
    const offset = Math.max(0, args.offset ?? 0);

    const ranked = await streamRankedLeaderboardRows(
      ctx.db
        .query('h2hSeasonStandings')
        .withIndex('by_season_points', (q) => q.eq('season', season))
        .order('desc'),
      { offset, limit, viewerId: viewer?._id },
    );

    const viewerEntry =
      viewer && ranked.viewerRank !== null && ranked.viewerRow
        ? {
            rank: ranked.viewerRank,
            userId: viewer._id,
            username: viewer.username ?? ANONYMOUS_NAME,
            displayName: viewer.displayName,
            ...toPlayerColors(viewer),
            points: ranked.viewerRow.totalPoints,
            raceCount: ranked.viewerRow.raceCount,
            correctPicks: ranked.viewerRow.correctPicks,
            totalPicks: ranked.viewerRow.totalPicks,
            isViewer: true,
          }
        : null;

    const enrichedRows = ranked.pageRows.map((row, index) => ({
      rank: offset + index + 1,
      userId: row.userId,
      username: row.username ?? ANONYMOUS_NAME,
      displayName: row.displayName,
      avatarUrl: row.avatarUrl,
      ...toPlayerColors(row),
      points: row.totalPoints,
      raceCount: row.raceCount,
      correctPicks: row.correctPicks,
      totalPicks: row.totalPicks,
      isViewer: viewer ? row.userId === viewer._id : false,
    }));

    return {
      entries: enrichedRows,
      totalCount: ranked.totalCount,
      hasMore: ranked.hasMore,
      viewerEntry,
    };
  },
});

export const myH2HPredictionHistory = query({
  args: {},
  handler: async (ctx) => {
    const viewer = await getViewer(ctx);
    if (!viewer) {
      return [];
    }

    const h2hScores = [];
    for await (const score of ctx.db
      .query('h2hScores')
      .withIndex('by_user', (q) => q.eq('userId', viewer._id))) {
      h2hScores.push(score);
    }

    // Group by raceId
    const byRace = new Map<Id<'races'>, Array<(typeof h2hScores)[number]>>();
    for (const score of h2hScores) {
      const existing = byRace.get(score.raceId) ?? [];
      existing.push(score);
      byRace.set(score.raceId, existing);
    }

    const weekends = await Promise.all(
      Array.from(byRace.entries()).map(async ([raceId, scores]) => {
        const race = await ctx.db.get(raceId);
        if (!race) {
          return null;
        }

        const sessions: Record<
          SessionType,
          { correctPicks: number; totalPicks: number; points: number } | null
        > = {
          quali: null,
          sprint_quali: null,
          sprint: null,
          race: null,
        };

        let totalPoints = 0;
        for (const score of scores) {
          sessions[score.sessionType] = {
            correctPicks: score.correctPicks,
            totalPicks: score.totalPicks,
            points: score.points,
          };
          totalPoints += score.points;
        }

        return {
          raceId,
          raceName: race.name,
          raceRound: race.round,
          raceDate: race.raceStartAt,
          hasSprint: race.hasSprint ?? false,
          sessions,
          totalPoints,
        };
      }),
    );

    return weekends
      .filter((w): w is NonNullable<typeof w> => w !== null)
      .sort((a, b) => b.raceDate - a.raceDate);
  },
});

/** Returns which races have H2H picks (for showing on My Predictions before results). */
export const myH2HPicksByRace = query({
  args: {},
  handler: async (ctx) => {
    const viewer = await getViewer(ctx);
    if (!viewer) {
      return [];
    }

    const predictions = [];
    for await (const prediction of ctx.db
      .query('h2hPredictions')
      .withIndex('by_user_race_session', (q) => q.eq('userId', viewer._id))) {
      predictions.push(prediction);
    }

    const byRace = new Map<Id<'races'>, Record<SessionType, boolean>>();
    for (const pred of predictions) {
      let sessions = byRace.get(pred.raceId);
      if (!sessions) {
        sessions = {
          quali: false,
          sprint_quali: false,
          sprint: false,
          race: false,
        };
        byRace.set(pred.raceId, sessions);
      }
      sessions[pred.sessionType] = true;
    }

    return Array.from(byRace.entries()).map(([raceId, sessions]) => ({
      raceId,
      sessions,
    }));
  },
});

export const getUserH2HPredictionHistory = query({
  args: { userId: v.id('users') },
  handler: async (ctx, args) => {
    const h2hScores = [];
    for await (const score of ctx.db
      .query('h2hScores')
      .withIndex('by_user', (q) => q.eq('userId', args.userId))) {
      h2hScores.push(score);
    }

    const byRace = new Map<Id<'races'>, Array<(typeof h2hScores)[number]>>();
    for (const score of h2hScores) {
      const existing = byRace.get(score.raceId) ?? [];
      existing.push(score);
      byRace.set(score.raceId, existing);
    }

    const weekends = await Promise.all(
      Array.from(byRace.entries()).map(async ([raceId, scores]) => {
        const race = await ctx.db.get(raceId);
        if (!race) {
          return null;
        }

        const sessions: Record<
          SessionType,
          { correctPicks: number; totalPicks: number; points: number } | null
        > = {
          quali: null,
          sprint_quali: null,
          sprint: null,
          race: null,
        };

        let totalPoints = 0;
        for (const score of scores) {
          sessions[score.sessionType] = {
            correctPicks: score.correctPicks,
            totalPicks: score.totalPicks,
            points: score.points,
          };
          totalPoints += score.points;
        }

        return {
          raceId,
          raceName: race.name,
          raceRound: race.round,
          raceDate: race.raceStartAt,
          hasSprint: race.hasSprint ?? false,
          sessions,
          totalPoints,
        };
      }),
    );

    return weekends
      .filter((w): w is NonNullable<typeof w> => w !== null)
      .sort((a, b) => b.raceDate - a.raceDate);
  },
});

export const getUserH2HPicksByRace = query({
  args: { userId: v.id('users') },
  handler: async (ctx, args) => {
    const viewer = await getViewer(ctx);
    const isOwner = viewer ? viewer._id === args.userId : false;

    const predictions = [];
    for await (const prediction of ctx.db
      .query('h2hPredictions')
      .withIndex('by_user_race_session', (q) => q.eq('userId', args.userId))) {
      predictions.push(prediction);
    }

    const now = isOwner ? 0 : Date.now();
    const byRace = new Map<Id<'races'>, Record<SessionType, boolean>>();

    // Predictions share a small set of races — fetch each distinct race once,
    // in parallel, instead of one sequential get per prediction row.
    const raceById = new Map<Id<'races'>, Doc<'races'> | null>();
    if (!isOwner) {
      const distinctRaceIds = [...new Set(predictions.map((p) => p.raceId))];
      const races = await Promise.all(
        distinctRaceIds.map((id) => ctx.db.get(id)),
      );
      distinctRaceIds.forEach((id, i) => raceById.set(id, races[i]));
    }

    for (const pred of predictions) {
      // Check lock time to determine visibility for non-owners
      if (!isOwner) {
        const race = raceById.get(pred.raceId);
        if (race) {
          const lockTimes: Record<SessionType, number | undefined> = {
            quali: race.qualiLockAt,
            sprint_quali: race.sprintQualiLockAt,
            sprint: race.sprintLockAt,
            race: race.predictionLockAt,
          };
          const lockTime = lockTimes[pred.sessionType];
          if (!lockTime || now < lockTime) {
            continue;
          }
        }
      }

      let sessions = byRace.get(pred.raceId);
      if (!sessions) {
        sessions = {
          quali: false,
          sprint_quali: false,
          sprint: false,
          race: false,
        };
        byRace.set(pred.raceId, sessions);
      }
      sessions[pred.sessionType] = true;
    }

    return Array.from(byRace.entries()).map(([raceId, sessions]) => ({
      raceId,
      sessions,
    }));
  },
});

export const getUserH2HDetailedPicks = query({
  args: { userId: v.id('users'), raceId: v.id('races') },
  handler: async (ctx, args) => {
    const viewer = await getViewer(ctx);
    const isOwner = viewer ? viewer._id === args.userId : false;

    const race = await ctx.db.get(args.raceId);
    if (!race) {
      return null;
    }

    const now = isOwner ? 0 : Date.now();

    const lockTimes: Record<SessionType, number | undefined> = {
      quali: race.qualiLockAt,
      sprint_quali: race.sprintQualiLockAt,
      sprint: race.sprintLockAt,
      race: race.predictionLockAt,
    };

    // Fetch predictions for this user+race
    const predictions = await ctx.db
      .query('h2hPredictions')
      .withIndex('by_user_race_session', (q) =>
        q.eq('userId', args.userId).eq('raceId', args.raceId),
      )
      .take(MAX_H2H_PREDICTIONS_PER_RACE);

    if (predictions.length === 0) {
      return null;
    }

    // Fetch results for this race (all sessions)
    const allResults = await ctx.db
      .query('h2hResults')
      .withIndex('by_race_session', (q) => q.eq('raceId', args.raceId))
      .take(MAX_H2H_PREDICTIONS_PER_RACE);

    // Fetch the matchups that raced this round. A pairing retired before this
    // race (or introduced after it) has nothing to say about it, and including
    // one would put a driver who was not in the car into the summary.
    const matchups = (
      await ctx.db
        .query('h2hMatchups')
        .withIndex('by_season', (q) => q.eq('season', race.season))
        .take(MAX_MATCHUP_ROWS_PER_SEASON)
    ).filter((matchup) => coversRound(matchup, race.round));

    // Build driver cache
    const driverIds = new Set<Id<'drivers'>>();
    for (const m of matchups) {
      driverIds.add(m.driver1Id);
      driverIds.add(m.driver2Id);
    }
    const driverCache = new Map<
      string,
      {
        _id: Id<'drivers'>;
        code: string;
        displayName: string;
        number: number | null;
        team: string | null;
        nationality: string | null;
      }
    >();
    const drivers = await Promise.all(
      [...driverIds].map((id) => ctx.db.get(id)),
    );
    for (const d of drivers) {
      if (d) {
        driverCache.set(d._id, {
          _id: d._id,
          code: d.code,
          displayName: d.displayName,
          number: d.number ?? null,
          team: d.team ?? null,
          nationality: d.nationality ?? null,
        });
      }
    }

    // Index results by session+matchup
    const resultsByKey = new Map<string, Id<'drivers'>>();
    for (const r of allResults) {
      resultsByKey.set(`${r.sessionType}:${r.matchupId}`, r.winnerId);
    }

    // Index matchups by id
    const matchupById = new Map<string, (typeof matchups)[number]>();
    for (const m of matchups) {
      matchupById.set(m._id, m);
    }

    // Group predictions by session
    const predictionsBySession = new Map<
      SessionType,
      Array<(typeof predictions)[number]>
    >();
    for (const pred of predictions) {
      const arr = predictionsBySession.get(pred.sessionType) ?? [];
      arr.push(pred);
      predictionsBySession.set(pred.sessionType, arr);
    }

    const result: Record<
      SessionType,
      Array<{
        matchupId: Id<'h2hMatchups'>;
        team: string;
        driver1: NonNullable<ReturnType<typeof driverCache.get>>;
        driver2: NonNullable<ReturnType<typeof driverCache.get>>;
        predictedWinnerId: Id<'drivers'>;
        actualWinnerId: Id<'drivers'> | null;
        isCorrect: boolean | null;
      }> | null
    > = {
      quali: null,
      sprint_quali: null,
      sprint: null,
      race: null,
    };

    for (const [sessionType, sessionPredictions] of predictionsBySession) {
      const lockTime = lockTimes[sessionType];
      if (!canViewH2HPicksForSession({ isOwner, lockTime, now })) {
        continue;
      }

      const picks = [];
      for (const pred of sessionPredictions) {
        const matchup = matchupById.get(pred.matchupId);
        if (!matchup) {
          continue;
        }

        const d1 = driverCache.get(matchup.driver1Id);
        const d2 = driverCache.get(matchup.driver2Id);
        if (!d1 || !d2) {
          continue;
        }

        const actualWinnerId =
          resultsByKey.get(`${sessionType}:${pred.matchupId}`) ?? null;

        picks.push({
          matchupId: pred.matchupId,
          team: matchup.team,
          driver1: d1,
          driver2: d2,
          predictedWinnerId: pred.predictedWinnerId,
          actualWinnerId,
          isCorrect:
            actualWinnerId === null
              ? null
              : pred.predictedWinnerId === actualWinnerId,
        });
      }

      result[sessionType] = picks;
    }

    return result;
  },
});

/** Lightweight H2H picks for a single session — used by the feed item popover. */
export const getH2HPicksForFeedItem = query({
  args: {
    userId: v.id('users'),
    raceId: v.id('races'),
    sessionType: sessionTypeValidator,
  },
  handler: async (ctx, args) => {
    const viewer = await getViewer(ctx);
    const isOwner = viewer?._id === args.userId;

    const race = await ctx.db.get(args.raceId);
    if (!race) {
      return null;
    }

    const lockTimes: Record<SessionType, number | undefined> = {
      quali: race.qualiLockAt,
      sprint_quali: race.sprintQualiLockAt,
      sprint: race.sprintLockAt,
      race: race.predictionLockAt,
    };
    const lockTime = lockTimes[args.sessionType];
    if (
      !canViewH2HPicksForSession({
        isOwner,
        lockTime,
        now: isOwner ? 0 : Date.now(),
      })
    ) {
      return null;
    }

    const preds = await ctx.db
      .query('h2hPredictions')
      .withIndex('by_user_race_session', (q) =>
        q
          .eq('userId', args.userId)
          .eq('raceId', args.raceId)
          .eq('sessionType', args.sessionType),
      )
      .take(16);

    if (preds.length === 0) {
      return null;
    }

    const results = await ctx.db
      .query('h2hResults')
      .withIndex('by_race_session', (q) =>
        q.eq('raceId', args.raceId).eq('sessionType', args.sessionType),
      )
      .take(16);

    const resultByMatchup = new Map<string, Id<'drivers'>>();
    for (const r of results) {
      resultByMatchup.set(String(r.matchupId), r.winnerId);
    }

    const enriched = await Promise.all(
      preds.map(async (pred) => {
        const matchup = await ctx.db.get(pred.matchupId);
        if (!matchup) {
          return null;
        }
        const [driver1, driver2] = await Promise.all([
          ctx.db.get(matchup.driver1Id),
          ctx.db.get(matchup.driver2Id),
        ]);
        const actualWinnerId =
          resultByMatchup.get(String(pred.matchupId)) ?? null;
        const correct =
          actualWinnerId !== null && actualWinnerId === pred.predictedWinnerId;
        return {
          matchupId: String(pred.matchupId),
          team: matchup.team,
          driver1: {
            _id: String(matchup.driver1Id),
            code: driver1?.code ?? '???',
            displayName: driver1?.displayName ?? 'Unknown',
            team: driver1?.team ?? null,
            number: driver1?.number ?? null,
            nationality: driver1?.nationality ?? null,
          },
          driver2: {
            _id: String(matchup.driver2Id),
            code: driver2?.code ?? '???',
            displayName: driver2?.displayName ?? 'Unknown',
            team: driver2?.team ?? null,
            number: driver2?.number ?? null,
            nationality: driver2?.nationality ?? null,
          },
          predictedWinnerId: String(pred.predictedWinnerId),
          actualWinnerId: actualWinnerId ? String(actualWinnerId) : null,
          correct,
          hasResult: actualWinnerId !== null,
        };
      }),
    );

    // Same constructors order as the header strip above it and the duel grid
    // the picks were made in. Unsorted, these came back in whatever order the
    // prediction rows happened to be written.
    return sortByConstructorStanding(
      enriched.filter((p) => p !== null),
      await loadConstructorPoints(ctx, race.season),
    );
  },
});

// ───────────────────────── Mutations ─────────────────────────

/**
 * The picks whose duel is on this race's grid.
 *
 * A pairing retired by a lineup change still exists, and a client holding an
 * old draft (or an open tab from before the change) can still send its id. A
 * row written for it makes the weekend read as complete when the duel that
 * replaced it is still open, which disables Save. Those picks are dropped and
 * the rest are saved, so the player is left with the one open duel to fill.
 */
export function picksOnThisWeekend<P>(
  picks: P[],
  matchups: Pick<Doc<'h2hMatchups'>, 'season' | 'fromRound' | 'toRound'>[],
  race: Pick<Doc<'races'>, 'season' | 'round'>,
): P[] {
  return picks.filter((_, index) => {
    const matchup = matchups[index];
    return (
      matchup !== undefined &&
      matchup.season === race.season &&
      coversRound(matchup, race.round)
    );
  });
}

export const submitH2HPredictions = mutation({
  args: {
    raceId: v.id('races'),
    /** A family player the viewer manages. Omitted: the viewer. */
    playerId: v.optional(v.id('users')),
    picks: v.array(
      v.object({
        matchupId: v.id('h2hMatchups'),
        predictedWinnerId: v.id('drivers'),
      }),
    ),
    sessionType: v.optional(sessionTypeValidator),
    /** Drawn by the "Random picks" button rather than chosen. */
    random: v.optional(v.boolean()),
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
        'H2H predictions are only open for the next upcoming race',
      );
    }

    // Gate: user must have main predictions submitted first. A Top 5 written
    // from default picks at a lock is not one the player submitted.
    if (!(await hasOwnTop5ForRace(ctx, player._id, args.raceId))) {
      throw new ConvexError('Submit your top 5 predictions first');
    }

    // Validate each pick
    const matchups: Doc<'h2hMatchups'>[] = [];
    for (const pick of args.picks) {
      const matchup = await ctx.db.get(pick.matchupId);
      if (!matchup) {
        throw new ConvexError('Matchup not found');
      }
      if (
        pick.predictedWinnerId !== matchup.driver1Id &&
        pick.predictedWinnerId !== matchup.driver2Id
      ) {
        throw new Error(
          'Predicted winner must be one of the drivers in the matchup',
        );
      }
      matchups.push(matchup);
    }
    const picks = picksOnThisWeekend(args.picks, matchups, race);
    if (args.picks.length > 0 && picks.length === 0) {
      throw new ConvexError(
        'The team-mate pairings have changed for this race. Refresh and pick again.',
      );
    }

    const existingForRace = await ctx.db
      .query('h2hPredictions')
      .withIndex('by_user_race_session', (q) =>
        q.eq('userId', player._id).eq('raceId', args.raceId),
      )
      .take(MAX_H2H_PREDICTIONS_PER_RACE);
    // Rows written from default picks (only ever in locked sessions) are not
    // the player's: their first save still seeds every open session.
    const hasExistingPredictionsForRace = existingForRace.some(isOwnPick);

    const sessionsToUpdate = resolveH2HSessionsToUpdate({
      hasSprint: Boolean(race.hasSprint),
      requestedSessionType: args.sessionType,
      hasExistingPredictionsForRace,
    });
    const isTargetedSessionUpdate = Boolean(
      args.sessionType && hasExistingPredictionsForRace,
    );

    const lockTimes: Record<SessionType, number | undefined> = {
      quali: race.qualiLockAt,
      sprint_quali: race.sprintQualiLockAt,
      sprint: race.sprintLockAt,
      race: race.predictionLockAt,
    };

    let updatedCount = 0;
    const savedSessions: SessionType[] = [];

    for (const sessionType of sessionsToUpdate) {
      const lockTime = lockTimes[sessionType];

      if (lockTime && now >= lockTime) {
        if (isTargetedSessionUpdate) {
          throw new ConvexError(
            `H2H predictions are locked for ${sessionType}`,
          );
        }
        continue;
      }
      savedSessions.push(sessionType);

      for (const pick of picks) {
        const existing = await ctx.db
          .query('h2hPredictions')
          .withIndex('by_user_race_session_matchup', (q) =>
            q
              .eq('userId', player._id)
              .eq('raceId', args.raceId)
              .eq('sessionType', sessionType)
              .eq('matchupId', pick.matchupId),
          )
          .unique();

        if (existing) {
          await ctx.db.patch(existing._id, {
            predictedWinnerId: pick.predictedWinnerId,
            updatedAt: now,
          });
        } else {
          await ctx.db.insert('h2hPredictions', {
            userId: player._id,
            raceId: args.raceId,
            sessionType,
            matchupId: pick.matchupId,
            predictedWinnerId: pick.predictedWinnerId,
            submittedAt: now,
            updatedAt: now,
          });
        }
        updatedCount++;
      }
    }

    if (updatedCount === 0) {
      throw new ConvexError('All sessions are locked');
    }

    // The first duel picks saved in a season complete a default made from the
    // first weekend Top 5. A no-op before DEFAULT_PICKS_FIRST_SEASON.
    await recordFirstWeekendDuels(ctx, {
      userId: player._id,
      race,
      sessionTypes: savedSessions,
      random: args.random ?? false,
      picks: picks.map((pick) => ({
        matchup: matchups[args.picks.indexOf(pick)]!,
        predictedWinnerId: pick.predictedWinnerId,
      })),
      now,
    });

    return { ok: true, updatedCount };
  },
});

/**
 * Season-long teammate head-to-head records, from the official classification.
 *
 * This is real Formula 1 data, not game data: for every session we already
 * store which of each teammate pair finished ahead, so the same rows that
 * settle a player's H2H picks also answer "who is beating who at Ferrari this
 * year". Public and viewer-independent.
 */
export const getTeammateBattles = query({
  args: { season: v.optional(v.number()) },
  handler: async (ctx, args) => {
    // A results table: it stays on last season until the new one has a
    // classified session, rather than reading empty from the day picks open.
    const season =
      args.season ??
      (await getClassifiedSeason(ctx, [
        'quali',
        'sprint_quali',
        'sprint',
        'race',
      ]));

    // Every pairing the season has had, retired ones included: a swap creates
    // a second record rather than continuing the first, so Verstappen's battle
    // with Hadjar and his battle with Lawson are listed as the separate
    // contests they are. Sized for a full grid plus mid-season changes.
    const matchups = await ctx.db
      .query('h2hMatchups')
      .withIndex('by_season', (q) => q.eq('season', season))
      .take(MAX_MATCHUP_ROWS_PER_SEASON);
    if (matchups.length === 0) {
      return {
        season,
        teams: [],
        sessionsCounted: 0,
        sessionCounts: {
          qualifying: 0,
          race: 0,
          sprintQualifying: 0,
          sprint: 0,
        },
        lastUpdated: null,
        seasonComplete: false,
      };
    }

    const matchupIds = new Set(matchups.map((matchup) => matchup._id));
    const races = await ctx.db
      .query('races')
      .withIndex('by_season_round', (q) => q.eq('season', season))
      .take(40);

    const outcomes: TeammateSessionOutcome[] = [];
    let sessionsCounted = 0;
    const sessionCounts = {
      qualifying: 0,
      race: 0,
      sprintQualifying: 0,
      sprint: 0,
    };
    let lastUpdated = 0;

    for (const race of races) {
      if (race.status === 'cancelled') {
        continue;
      }
      const seenSessions = new Set<SessionType>();
      for await (const result of ctx.db
        .query('h2hResults')
        .withIndex('by_race_session', (q) => q.eq('raceId', race._id))) {
        if (!matchupIds.has(result.matchupId)) {
          continue;
        }
        outcomes.push({
          matchupId: result.matchupId,
          sessionType: result.sessionType,
          winnerId: result.winnerId,
        });
        seenSessions.add(result.sessionType);
        lastUpdated = Math.max(lastUpdated, result.publishedAt);
      }

      sessionsCounted += seenSessions.size;
      for (const sessionType of seenSessions) {
        switch (sessionType) {
          case 'quali':
            sessionCounts.qualifying += 1;
            break;
          case 'race':
            sessionCounts.race += 1;
            break;
          case 'sprint_quali':
            sessionCounts.sprintQualifying += 1;
            break;
          case 'sprint':
            sessionCounts.sprint += 1;
            break;
        }
      }
    }

    const tallies = tallyTeammateBattles(outcomes);

    const driverIds = new Set<Id<'drivers'>>();
    for (const matchup of matchups) {
      driverIds.add(matchup.driver1Id);
      driverIds.add(matchup.driver2Id);
    }
    const driverDocs = await Promise.all(
      [...driverIds].map((driverId) => ctx.db.get(driverId)),
    );
    const driverById = new Map(
      driverDocs.flatMap((driver) => (driver ? [[driver._id, driver]] : [])),
    );

    function describe(
      driverId: Id<'drivers'>,
      tally: ReturnType<typeof emptyTally>,
    ) {
      const driver = driverById.get(driverId);
      return {
        driverId,
        code: driver?.code ?? '???',
        displayName: driver?.displayName ?? 'Unknown driver',
        number: driver?.number ?? null,
        nationality: driver?.nationality ?? null,
        ...tally,
      };
    }

    const constructorPoints = await loadConstructorPoints(ctx, season);
    const teams = sortByConstructorStanding(
      matchups.map((matchup) => {
        const tally = tallies.get(matchup._id) ?? new Map();
        const driver1 = describe(
          matchup.driver1Id,
          tally.get(matchup.driver1Id) ?? emptyTally(),
        );
        const driver2 = describe(
          matchup.driver2Id,
          tally.get(matchup.driver2Id) ?? emptyTally(),
        );
        return {
          matchupId: matchup._id,
          team: matchup.team,
          fromRound: matchup.fromRound ?? 1,
          toRound: matchup.toRound,
          // Show whoever is ahead on the left, the way a battle is usually
          // written up. Ties keep the roster order.
          drivers:
            driver2.total > driver1.total
              ? [driver2, driver1]
              : [driver1, driver2],
          sessionsSettled: driver1.total + driver2.total,
        };
      }),
      constructorPoints,
    ).sort((a, b) =>
      // Constructor order groups a team with itself; chronological within that
      // so Hadjar's Red Bull stint sits above Lawson's rather than whichever
      // row the index happened to return first.
      a.team === b.team ? a.fromRound - b.fromRound : 0,
    );

    // Every round run, so the records are final: the page says who beat whom
    // rather than who leads. Read from the calendar, never the date, so it
    // reads false again mid-season next year.
    const scheduled = races.filter((race) => race.status !== 'cancelled');
    const seasonComplete =
      scheduled.length > 0 &&
      scheduled.every((race) => race.status === 'finished');

    return {
      season,
      teams,
      sessionsCounted,
      sessionCounts,
      lastUpdated: lastUpdated || null,
      seasonComplete,
    };
  },
});
