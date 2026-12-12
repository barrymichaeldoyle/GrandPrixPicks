import type { SessionType } from '@grandprixpicks/shared/sessions';

import type { Id } from '../_generated/dataModel';
import type { QueryCtx } from '../_generated/server';
import {
  calendarRaces,
  loadLastStartedRace,
  loadLatestCalendarRace,
  loadNextUpcomingRace,
} from './calendarRaces';

/**
 * Only reachable with no races in the database at all, which in practice means
 * a fresh deployment before seeding. Every other path answers from data.
 */
const FALLBACK_SEASON = 2026;

/**
 * Which season the app is currently in, derived from the calendar rather than
 * declared in a constant.
 *
 * The next race that has not locked yet is the best answer: during a season it
 * is that season, and the moment the first race of the next one is scheduled
 * the whole app rolls over on its own. Between the last race of a season and
 * the first of the next there is no open race, so it falls back to the latest
 * race that exists. Once next year's calendar is seeded that is next year:
 * right for the calendar, picks and leagues, wrong for anything that reports
 * results, which would read an empty season all winter. Those use
 * `getReportingSeason`.
 *
 * Deliberately not a hardcoded year. A constant has to be remembered every
 * January, and the thing that gets forgotten is never the obvious page.
 */
export async function getCurrentSeason(
  ctx: Pick<QueryCtx, 'db'>,
): Promise<number> {
  const nextUpcomingRace = await loadNextUpcomingRace(ctx, Date.now());
  if (nextUpcomingRace) {
    return nextUpcomingRace.season;
  }

  const latestRace = await loadLatestCalendarRace(ctx);
  return latestRace?.season ?? FALLBACK_SEASON;
}

/**
 * The season whose standings and stats are worth showing now: the open
 * round's season while one is open, otherwise the season that raced last.
 *
 * Every board, championship and stat that defaults its season reads this, so
 * seeding next year's calendar in December leaves them on the season that just
 * finished instead of an empty one. They move when round 1 opens for picks
 * (`loadNextUpcomingRace`), the same moment the picker takes over.
 */
export async function getReportingSeason(
  ctx: Pick<QueryCtx, 'db'>,
): Promise<number> {
  const now = Date.now();
  const nextUpcomingRace = await loadNextUpcomingRace(ctx, now);
  if (nextUpcomingRace) {
    return nextUpcomingRace.season;
  }
  return (await getLastRacedSeason(ctx, now)) ?? (await getCurrentSeason(ctx));
}

/**
 * The season that raced most recently: the one whose results, standings and
 * recap are the latest that exist.
 *
 * It differs from `getCurrentSeason` between the day next year's calendar is
 * seeded and its first race. Through that stretch the app is pointed at the
 * new season for picks, but everything that reports what has happened (the
 * championship table, the last weekend's board, the season recap) still
 * belongs to the old one. Null before any race has started.
 */
export async function getLastRacedSeason(
  ctx: Pick<QueryCtx, 'db'>,
  now: number,
): Promise<number | null> {
  return (await loadLastStartedRace(ctx, now))?.season ?? null;
}

/**
 * The season and round the app is currently pointed at: the next race that has
 * not locked, or the latest race once the season is over.
 *
 * Anything lineup-sensitive needs the round as well as the season, because who
 * is in which car is a per-round fact. Callers that already know which race
 * they are rendering should pass that race's round instead of calling this —
 * a past race page must resolve the grid as it was, not as it is now.
 */
export async function getCurrentSeasonAndRound(
  ctx: Pick<QueryCtx, 'db'>,
): Promise<{ season: number; round: number }> {
  const nextUpcomingRace = await loadNextUpcomingRace(ctx, Date.now());
  if (nextUpcomingRace) {
    return {
      season: nextUpcomingRace.season,
      round: nextUpcomingRace.round,
    };
  }

  const latestRace = await loadLatestCalendarRace(ctx);
  return {
    season: latestRace?.season ?? FALLBACK_SEASON,
    round: latestRace?.round ?? 1,
  };
}

/**
 * How many of the latest published results `getClassifiedSeason` reads. A
 * season's opening weekend publishes at most four sessions, so this always
 * reaches back past the boundary into the season before.
 */
const RECENT_RESULTS = 40;

/**
 * The newest season with a published result for one of `sessionTypes`: the
 * season a results table has something to show for.
 *
 * `getReportingSeason` moves to next year the moment round 1 opens for picks,
 * which is right for the boards players compete on and wrong for a table of
 * what has happened: from then until the first session, the team-mate
 * battles, the qualifying championship and the standings would show an empty
 * season for weeks. Those read this instead, so they keep last season's final
 * tables until the new one has something in it, then move on their own.
 *
 * Each table passes the sessions it counts. The standings move with the first
 * race or sprint, not with qualifying: a qualifying result scores no points,
 * and moving on it would show a table of zeros for a day.
 *
 * Read from results rather than the clock, so it updates the moment a result
 * is published and needs no `Date.now()` unless nothing is published at all.
 */
export async function getClassifiedSeason(
  ctx: Pick<QueryCtx, 'db'>,
  sessionTypes: readonly SessionType[],
): Promise<number> {
  const recent = await ctx.db
    .query('results')
    .withIndex('by_publishedAt')
    .order('desc')
    .take(RECENT_RESULTS);
  const raceIds = new Set<Id<'races'>>();
  for (const result of recent) {
    if (sessionTypes.includes(result.sessionType)) {
      raceIds.add(result.raceId);
    }
  }
  const races = [];
  for (const raceId of raceIds) {
    const race = await ctx.db.get('races', raceId);
    if (race) {
      races.push(race);
    }
  }
  // Scenario fixtures in dev carry results too; they belong to no season.
  const seasons = calendarRaces(races).map((race) => race.season);
  if (seasons.length > 0) {
    return Math.max(...seasons);
  }
  return (
    (await getLastRacedSeason(ctx, Date.now())) ?? (await getCurrentSeason(ctx))
  );
}
