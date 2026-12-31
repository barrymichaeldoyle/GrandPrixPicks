/** "Abu Dhabi Grand Prix" is "Abu Dhabi GP" in a row beside its flag. */
export function shortRaceName(name: string): string {
  return name.replace(/ Grand Prix$/, ' GP');
}

/**
 * And just "Abu Dhabi" as the title of its own page. "Dutch" is no place on
 * its own, so a race named after a people keeps its GP.
 */
export function placeName(name: string): string {
  const place = name.replace(/ Grand Prix$/, '');
  return /(?:ish|ian|ese|utch)$/.test(place) ? shortRaceName(name) : place;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * "4 to 6 Dec", or "30 Oct to 1 Nov" across a month end: the two days before
 * the race to the race, in track time.
 */
export function weekendDates(raceStart: string, timeZone?: string): string {
  const race = new Date(raceStart);
  function parts(date: Date) {
    const formatted = new Intl.DateTimeFormat('en-GB', {
      day: 'numeric',
      month: 'short',
      timeZone,
    }).formatToParts(date);
    return {
      day: formatted.find((part) => part.type === 'day')?.value ?? '',
      month: formatted.find((part) => part.type === 'month')?.value ?? '',
    };
  }
  const start = parts(new Date(race.getTime() - 2 * DAY_MS));
  const end = parts(race);
  return start.month === end.month
    ? `${start.day} to ${end.day} ${end.month}`
    : `${start.day} ${start.month} to ${end.day} ${end.month}`;
}
