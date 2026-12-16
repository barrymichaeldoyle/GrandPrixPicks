/**
 * From this season, `/races/<slug>` is the one page for a Grand Prix weekend,
 * game and reading together, and the mobile race screen carries the same
 * sections. See `docs/race-weekend-page.md`.
 *
 * Kept apart from `raceContent` so that asking whether a race has a weekend
 * page does not import the writing: the web route's `head` asks it, and
 * everything that answers it lands in the first download.
 */
export const FIRST_WEEKEND_PAGE_SEASON = 2027;

export function hasWeekendPage(race: { season: number }): boolean {
  return race.season >= FIRST_WEEKEND_PAGE_SEASON;
}

/** The same answer from a race slug ("australia-2027") alone. */
export function slugHasWeekendPage(raceSlug: string): boolean {
  const year = /-(\d{4})$/.exec(raceSlug)?.[1];
  return year !== undefined && Number(year) >= FIRST_WEEKEND_PAGE_SEASON;
}
