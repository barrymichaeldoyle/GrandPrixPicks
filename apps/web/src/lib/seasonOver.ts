/**
 * Every round on the calendar has run (or been cancelled) and there is no next
 * race. The calendar page's head reads it, so it is a module of its own rather
 * than part of a heavier one. Read from the data, never the date, so the page
 * reads as a season in progress again once the next calendar is loaded.
 */
export function isSeasonOver(
  races: readonly { status: string }[],
  nextRace: unknown,
): boolean {
  return (
    nextRace == null &&
    races.length > 0 &&
    races.every(
      (race) => race.status === 'finished' || race.status === 'cancelled',
    )
  );
}
