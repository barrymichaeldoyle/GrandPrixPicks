import type { SessionType } from '@grandprixpicks/shared/sessions';
import { v } from 'convex/values';

import type { Doc, Id } from './_generated/dataModel';
import type { QueryCtx } from './_generated/server';
import { query } from './_generated/server';
import { loadCombinedSeasonRows } from './leaderboards';
import { getViewer } from './lib/auth';
import { calendarRaces, loadNextUpcomingRace } from './lib/calendarRaces';
import { streamRankedLeaderboardRows } from './lib/leaderboard';
import { loadStintsForSeason, teamForRound } from './lib/lineups';
import { getLastRacedSeason, getReportingSeason } from './lib/season';
import { toUserIdentity } from './lib/userIdentity';
import { combinedRankWithinRace } from './lib/weekendRank';

/** More rounds than any season has had; the calendar read is bounded by it. */
const MAX_ROUNDS = 40;

type WeekendRecap = {
  raceId: Id<'races'>;
  raceSlug: string;
  raceName: string;
  round: number;
  /**
   * Top 5 plus H2H points across every scored session of the weekend, the
   * score the weekend leaderboard (`getCombinedRaceLeaderboard`) ranks on.
   */
  points: number;
  top5Points: number;
  h2hPoints: number;
  /** Rank on that weekend's board, ties sharing a place. */
  rank: number | null;
  players: number;
};

/**
 * The best weekend: the highest place on a weekend's board, then the larger
 * field (P1 of 20 beats P1 of 12), then more points, then the earlier round.
 * Points alone would crown a sprint weekend nearly every time. A weekend with
 * no rank (`rankWeekends: false`) ranks below any with one.
 */
export function pickBestWeekend(
  weekends: ReadonlyArray<WeekendRecap>,
): WeekendRecap | null {
  let best: WeekendRecap | null = null;
  for (const weekend of weekends) {
    if (best === null) {
      best = weekend;
      continue;
    }
    const rank = weekend.rank ?? Number.POSITIVE_INFINITY;
    const bestRank = best.rank ?? Number.POSITIVE_INFINITY;
    const better =
      rank !== bestRank
        ? rank < bestRank
        : weekend.players !== best.players
          ? weekend.players > best.players
          : weekend.points !== best.points
            ? weekend.points > best.points
            : weekend.round < best.round;
    if (better) {
      best = weekend;
    }
  }
  return best;
}

type SessionRecap = {
  raceSlug: string;
  raceName: string;
  round: number;
  sessionType: SessionType;
  /** Top 5 plus H2H points for the one session. */
  points: number;
  top5Points: number;
  h2hPoints: number;
};

type DriverRecap = {
  code: string;
  name: string;
  team: string | null;
  timesPicked: number;
  timesInTopFive: number;
};

export type SeasonRecap = {
  season: number;
  /** Every non-cancelled calendar race of the season has a finished status. */
  seasonComplete: boolean;
  roundsInSeason: number;
  roundsFinished: number;
  player: {
    username?: string;
    displayName?: string;
    avatarUrl?: string;
  };
  /**
   * The headline: the player's row on the season board, Top 5 plus H2H
   * points, as `/leaderboard`, the landing page's final standings and the
   * champion use it. Rank and player count are read from the same rows
   * (`loadCombinedSeasonRows`), so ties share a place exactly as they do
   * there. Rank is null when the player has no row on the board.
   */
  combined: {
    points: number;
    top5Points: number;
    h2hPoints: number;
    rank: number | null;
    players: number;
    /** Weekends with a published Top 5 or H2H score. */
    weekendsScored: number;
  };
  /** Top 5 detail, for the page's pick breakdown. */
  topFive: {
    points: number;
    rank: number | null;
    players: number;
    weekendsScored: number;
    sessionsScored: number;
    /** Picks placed on the exact finishing position (5 pts). */
    exactPicks: number;
    /** Picks one place off (3 pts). */
    nearPicks: number;
    /** Picks whose driver finished in the top 5, two or more places off (1 pt). */
    topFivePicks: number;
    totalPicks: number;
    /** Sessions where the P1 pick won. */
    winnerCalls: number;
  };
  h2h: {
    points: number;
    rank: number | null;
    players: number;
    correct: number;
    total: number;
  } | null;
  /**
   * The weekend the player finished highest on that weekend's board
   * (`pickBestWeekend`). Ranked on position rather than points, because a
   * sprint weekend has twice the sessions to score in.
   */
  bestWeekend: WeekendRecap | null;
  bestSession: SessionRecap | null;
  mostBacked: DriverRecap | null;
  weekends: WeekendRecap[];
};

/** A season's calendar races, cancelled rounds left out. */
async function loadSeasonRaces(
  ctx: QueryCtx,
  season: number,
): Promise<Doc<'races'>[]> {
  return calendarRaces(
    await ctx.db
      .query('races')
      .withIndex('by_season_round', (q) => q.eq('season', season))
      .take(MAX_ROUNDS),
  ).filter((race) => race.status !== 'cancelled');
}

type CombinedBoardRows = Awaited<ReturnType<typeof loadCombinedSeasonRows>>;

/** The player's `SeasonRecap['combined']`, read off the season board's rows. */
function combinedStanding(
  boardRows: CombinedBoardRows,
  userId: Id<'users'>,
  weekendsScored: number,
): SeasonRecap['combined'] {
  const boardRow = boardRows.find((row) => row.userId === userId);
  return {
    points: boardRow ? boardRow.top5Points + boardRow.h2hPoints : 0,
    top5Points: boardRow?.top5Points ?? 0,
    h2hPoints: boardRow?.h2hPoints ?? 0,
    rank: boardRow?.rank ?? null,
    players: boardRows.length,
    weekendsScored,
  };
}

/**
 * Just `loadSeasonRecap(...).combined`, for a caller that needs nothing else
 * (the season recap email): the season board and the player's own scores,
 * without the Top 5 and H2H boards, the pick breakdown or the lineups.
 */
export async function loadCombinedStanding(
  ctx: QueryCtx,
  userId: Id<'users'>,
  season: number,
): Promise<SeasonRecap['combined']> {
  const seasonRaceIds = new Set(
    (await loadSeasonRaces(ctx, season)).map((race) => race._id),
  );
  const scoredRaceIds = new Set<Id<'races'>>();
  for (const table of ['scores', 'h2hScores'] as const) {
    for await (const score of ctx.db
      .query(table)
      .withIndex('by_user', (q) => q.eq('userId', userId))) {
      if (seasonRaceIds.has(score.raceId)) {
        scoredRaceIds.add(score.raceId);
      }
    }
  }
  return combinedStanding(
    await loadCombinedSeasonRows(ctx, { season }),
    userId,
    scoredRaceIds.size,
  );
}

/** Every round of the season has run and been scored. */
function isSeasonComplete(seasonRaces: ReadonlyArray<Doc<'races'>>): boolean {
  return (
    seasonRaces.length > 0 &&
    seasonRaces.every((race) => race.status === 'finished')
  );
}

/**
 * One player's season in numbers, for the recap page and its share card.
 *
 * It leads with the season board (`combined`): Top 5 plus H2H, the board that
 * names the champion. Weekends, the best weekend and the best session are on
 * the same terms. The Top 5 and H2H blocks are the detail beneath it.
 *
 * Everything here is derived from `scores`, `h2hScores` and the two season
 * standings tables, which only hold published results, so nothing leaks a
 * pick before its session locks and the payload is safe to serve to a
 * crawler. The one thing it reads outside the scored record is the lineup
 * table, to colour the most-backed driver in the team they were actually
 * driving for.
 */
export async function loadSeasonRecap(
  ctx: QueryCtx,
  user: Doc<'users'>,
  season: number,
  options: {
    /**
     * Rank the player inside each weekend's field. That reads every score of
     * every round, which the recap page wants for its weekend list and the
     * dashboard's season card does not show. Off, each weekend's `rank` is
     * null and `players` is 0.
     */
    rankWeekends?: boolean;
    /**
     * The season board's rows, when the caller has already read them. They
     * are every standing of the season, so the off-season loader shares its
     * read instead of making it twice.
     */
    boardRows?: CombinedBoardRows;
  } = {},
): Promise<SeasonRecap> {
  const rankWeekends = options.rankWeekends ?? true;
  const seasonRaces = await loadSeasonRaces(ctx, season);
  const raceById = new Map(seasonRaces.map((race) => [race._id, race]));
  const roundsFinished = seasonRaces.filter(
    (race) => race.status === 'finished',
  ).length;

  const scores: Doc<'scores'>[] = [];
  for await (const score of ctx.db
    .query('scores')
    .withIndex('by_user', (q) => q.eq('userId', user._id))) {
    if (raceById.has(score.raceId)) {
      scores.push(score);
    }
  }

  const h2hScores: Doc<'h2hScores'>[] = [];
  for await (const score of ctx.db
    .query('h2hScores')
    .withIndex('by_user', (q) => q.eq('userId', user._id))) {
    if (raceById.has(score.raceId)) {
      h2hScores.push(score);
    }
  }

  const pointsByRace = new Map<
    Id<'races'>,
    { top5Points: number; h2hPoints: number }
  >();
  const pointsBySession = new Map<
    string,
    {
      race: Doc<'races'>;
      sessionType: SessionType;
      points: number;
      top5Points: number;
      h2hPoints: number;
    }
  >();
  function addPoints(
    race: Doc<'races'>,
    sessionType: SessionType,
    board: 'top5Points' | 'h2hPoints',
    points: number,
  ) {
    const weekend = pointsByRace.get(race._id) ?? {
      top5Points: 0,
      h2hPoints: 0,
    };
    weekend[board] += points;
    pointsByRace.set(race._id, weekend);
    const key = `${race._id}:${sessionType}`;
    const session = pointsBySession.get(key) ?? {
      race,
      sessionType,
      points: 0,
      top5Points: 0,
      h2hPoints: 0,
    };
    session.points += points;
    session[board] += points;
    pointsBySession.set(key, session);
  }
  for (const score of h2hScores) {
    addPoints(
      raceById.get(score.raceId)!,
      score.sessionType,
      'h2hPoints',
      score.points,
    );
  }

  let exactPicks = 0;
  let nearPicks = 0;
  let topFivePicks = 0;
  let totalPicks = 0;
  let winnerCalls = 0;
  const pickCounts = new Map<
    Id<'drivers'>,
    { timesPicked: number; timesInTopFive: number; lastRound: number }
  >();

  for (const score of scores) {
    const race = raceById.get(score.raceId)!;
    addPoints(race, score.sessionType, 'top5Points', score.points);
    for (const pick of score.breakdown ?? []) {
      totalPicks++;
      if (pick.points === 5) {
        exactPicks++;
        if (pick.predictedPosition === 1) {
          winnerCalls++;
        }
      } else if (pick.points === 3) {
        nearPicks++;
      } else if (pick.points === 1) {
        topFivePicks++;
      }
      const inTopFive =
        pick.actualPosition !== undefined && pick.actualPosition <= 5;
      const count = pickCounts.get(pick.driverId) ?? {
        timesPicked: 0,
        timesInTopFive: 0,
        lastRound: 0,
      };
      count.timesPicked++;
      if (inTopFive) {
        count.timesInTopFive++;
      }
      count.lastRound = Math.max(count.lastRound, race.round);
      pickCounts.set(pick.driverId, count);
    }
  }

  // Earliest round first, so a tie for the best session goes to the one that
  // set the mark, as it does for the best weekend below.
  let bestSession: SessionRecap | null = null;
  for (const session of [...pointsBySession.values()].sort(
    (a, b) => a.race.round - b.race.round,
  )) {
    if (bestSession === null || session.points > bestSession.points) {
      bestSession = {
        raceSlug: session.race.slug,
        raceName: session.race.name,
        round: session.race.round,
        sessionType: session.sessionType,
        points: session.points,
        top5Points: session.top5Points,
        h2hPoints: session.h2hPoints,
      };
    }
  }

  const weekends: WeekendRecap[] = [];
  for (const [raceId, { top5Points, h2hPoints }] of pointsByRace) {
    const race = raceById.get(raceId)!;
    const rank = rankWeekends
      ? await combinedRankWithinRace(ctx, raceId, user._id)
      : null;
    weekends.push({
      raceId,
      raceSlug: race.slug,
      raceName: race.name,
      round: race.round,
      points: top5Points + h2hPoints,
      top5Points,
      h2hPoints,
      rank: rank?.position ?? null,
      players: rank?.totalPlayers ?? 0,
    });
  }
  weekends.sort((a, b) => a.round - b.round);

  const bestWeekend = pickBestWeekend(weekends);

  let mostBacked: DriverRecap | null = null;
  let mostBackedCount: { timesPicked: number; timesInTopFive: number } | null =
    null;
  let mostBackedId: Id<'drivers'> | null = null;
  let mostBackedRound = 0;
  for (const [driverId, count] of pickCounts) {
    const better =
      mostBackedCount === null ||
      count.timesPicked > mostBackedCount.timesPicked ||
      (count.timesPicked === mostBackedCount.timesPicked &&
        count.timesInTopFive > mostBackedCount.timesInTopFive);
    if (better) {
      mostBackedCount = count;
      mostBackedId = driverId;
      mostBackedRound = count.lastRound;
    }
  }
  if (mostBackedId && mostBackedCount) {
    const driver = await ctx.db.get(mostBackedId);
    if (driver) {
      const stints = await loadStintsForSeason(ctx, season);
      mostBacked = {
        code: driver.code,
        name: driver.displayName,
        team:
          teamForRound(stints, driver._id, mostBackedRound) ??
          driver.team ??
          null,
        timesPicked: mostBackedCount.timesPicked,
        timesInTopFive: mostBackedCount.timesInTopFive,
      };
    }
  }

  const standing = await ctx.db
    .query('seasonStandings')
    .withIndex('by_user_season', (q) =>
      q.eq('userId', user._id).eq('season', season),
    )
    .unique();
  const ranked = await streamRankedLeaderboardRows(
    ctx.db
      .query('seasonStandings')
      .withIndex('by_season_points', (q) => q.eq('season', season))
      .order('desc'),
    { offset: 0, limit: 1, viewerId: user._id },
  );

  const boardRows =
    options.boardRows ?? (await loadCombinedSeasonRows(ctx, { season }));

  let h2h: SeasonRecap['h2h'] = null;
  const h2hStanding = await ctx.db
    .query('h2hSeasonStandings')
    .withIndex('by_user_season', (q) =>
      q.eq('userId', user._id).eq('season', season),
    )
    .unique();
  if (h2hStanding && h2hStanding.totalPicks > 0) {
    const h2hRanked = await streamRankedLeaderboardRows(
      ctx.db
        .query('h2hSeasonStandings')
        .withIndex('by_season_points', (q) => q.eq('season', season))
        .order('desc'),
      { offset: 0, limit: 1, viewerId: user._id },
    );
    h2h = {
      points: h2hStanding.totalPoints,
      rank: h2hRanked.viewerRank,
      players: h2hRanked.totalCount,
      correct: h2hStanding.correctPicks,
      total: h2hStanding.totalPicks,
    };
  }

  return {
    season,
    seasonComplete: isSeasonComplete(seasonRaces),
    roundsInSeason: seasonRaces.length,
    roundsFinished,
    player: toUserIdentity(user),
    combined: combinedStanding(boardRows, user._id, weekends.length),
    topFive: {
      points: standing?.totalPoints ?? 0,
      rank: ranked.viewerRank,
      players: ranked.totalCount,
      weekendsScored: new Set(scores.map((score) => score.raceId)).size,
      sessionsScored: scores.length,
      exactPicks,
      nearPicks,
      topFivePicks,
      totalPicks,
      winnerCalls,
    },
    h2h,
    bestWeekend,
    bestSession,
    mostBacked,
    weekends,
  };
}

/**
 * A player's season recap by username. Public: the profile it hangs off is
 * public, and every figure comes from published results.
 */
export const getSeasonRecap = query({
  args: { username: v.string(), season: v.optional(v.number()) },
  handler: async (ctx, args): Promise<SeasonRecap | null> => {
    const user = await ctx.db
      .query('users')
      .withIndex('by_username', (q) => q.eq('username', args.username))
      .unique();
    if (!user || user.deletingAt !== undefined) {
      return null;
    }
    const season = args.season ?? (await getReportingSeason(ctx));
    return await loadSeasonRecap(ctx, user, season);
  },
});

/** More players than a season has ever ended level on points at the top. */
const MAX_CHAMPIONS = 3;

export type OffSeasonRecap = {
  season: number;
  /**
   * P1 on the season board (Top 5 plus H2H points, as `/leaderboard` and the
   * landing page's final standings rank it). More than one only on a tie.
   */
  champions: Array<{
    userId: Id<'users'>;
    username?: string;
    avatarUrl?: string;
  }>;
  /**
   * The viewer's figures, as their recap page and its share card print them:
   * their place on the same season board the champion tops. Null when they
   * scored nothing that season.
   */
  viewer: {
    username: string | null;
    points: number;
    rank: number | null;
    players: number;
    bestWeekend: {
      raceSlug: string;
      raceName: string;
      round: number;
      points: number;
      /** Place on that weekend's board. */
      rank: number | null;
      players: number;
    } | null;
  } | null;
};

/**
 * The finished season, for the dashboard's lead card through the off season.
 *
 * Null unless both of these hold:
 *
 * - No race is open for picks (`loadNextUpcomingRace`). The moment next
 *   season's first round is seeded the picker leads again, with no code
 *   change, because inserting that race re-runs this query.
 * - Every non-cancelled round of the last raced season is `finished`
 *   (`getLastRacedSeason`, then `isSeasonComplete`). A round only becomes
 *   `finished` when its race result is published, so the final weekend is
 *   never reported as a finished season while it is still being run.
 *
 * Neither condition is a clock read the client would have to redo: both change
 * only when a race row changes, which is what re-runs a Convex query. The
 * `now` is for `loadNextUpcomingRace`, whose lock-time filter only matters
 * while a race is upcoming, which is exactly when this returns null.
 */
export async function loadOffSeasonRecap(
  ctx: QueryCtx,
  viewer: Doc<'users'> | null,
  now: number,
): Promise<OffSeasonRecap | null> {
  if (!viewer || (await loadNextUpcomingRace(ctx, now))) {
    return null;
  }
  const season = await getLastRacedSeason(ctx, now);
  if (
    season === null ||
    !isSeasonComplete(await loadSeasonRaces(ctx, season))
  ) {
    return null;
  }

  const boardRows = await loadCombinedSeasonRows(ctx, { season });
  // Weekend ranks too, so the card names the same best weekend as the recap
  // page. Between seasons nothing writes scores, so the query stays cached.
  const recap = await loadSeasonRecap(ctx, viewer, season, { boardRows });

  const champions = boardRows
    .filter((row) => row.rank === 1)
    .slice(0, MAX_CHAMPIONS)
    .map((row) => ({
      userId: row.userId,
      username: row.username,
      avatarUrl: row.avatarUrl,
    }));

  const { bestWeekend } = recap;
  return {
    season,
    champions,
    viewer:
      recap.combined.weekendsScored === 0
        ? null
        : {
            username: viewer.username ?? null,
            points: recap.combined.points,
            rank: recap.combined.rank,
            players: recap.combined.players,
            bestWeekend: bestWeekend
              ? {
                  raceSlug: bestWeekend.raceSlug,
                  raceName: bestWeekend.raceName,
                  round: bestWeekend.round,
                  points: bestWeekend.points,
                  rank: bestWeekend.rank,
                  players: bestWeekend.players,
                }
              : null,
          },
  };
}

/**
 * The signed-in viewer's finished season, or null outside the off season.
 * See `loadOffSeasonRecap`. Seeded into the dashboard's SSR payload by
 * `home.getDashboardPageData`.
 */
export const getMyOffSeasonRecap = query({
  args: {},
  handler: async (ctx): Promise<OffSeasonRecap | null> =>
    await loadOffSeasonRecap(ctx, await getViewer(ctx), Date.now()),
});
