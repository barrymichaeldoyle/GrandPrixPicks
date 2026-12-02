import type { QueryCtx } from '../_generated/server';
import {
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
 * the first of the next there is no upcoming race, so it falls back to the
 * latest race that exists, which keeps a completed season showing its own
 * standings through the winter instead of an empty next one.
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
