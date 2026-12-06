/**
 * The last race day of the published next-season calendar
 * (`CALENDAR_2027` in `calendar2027.ts`), on its own so the header can read it
 * without pulling the whole calendar into the client entry. A test holds it to
 * the calendar, so editing the final round there fails until this follows.
 */
export const NEXT_CALENDAR_LAST_RACE_DATE = '2027-12-12';

/**
 * The season a player waiting between seasons is waiting for: the published
 * calendar's season until its last race day, the one after it from then. The
 * landing hero (`OffSeasonHero`) and the header's reminder button both read
 * it, so they always name the same year.
 */
export function upcomingSeason(now: number): number {
  const season = Number(NEXT_CALENDAR_LAST_RACE_DATE.slice(0, 4));
  const lastRace = Date.parse(`${NEXT_CALENDAR_LAST_RACE_DATE}T00:00:00Z`);
  return now < lastRace ? season : season + 1;
}
