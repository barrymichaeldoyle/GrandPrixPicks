type WeekendRace = {
  raceStartAt: number;
  fp1StartAt?: number;
  sprintQualiStartAt?: number;
  qualiStartAt?: number;
};

/**
 * "4 to 6 December": the weekend's first session to its race, in the track's
 * own days, so the server and every reader print the same thing.
 */
export function weekendDates(
  race: WeekendRace,
  timeZone: string,
  {
    month = 'long',
    year = false,
  }: { month?: 'long' | 'short'; year?: boolean } = {},
): string {
  const startAt = Math.min(
    race.fp1StartAt ??
      race.sprintQualiStartAt ??
      race.qualiStartAt ??
      race.raceStartAt,
    race.raceStartAt,
  );
  const first = dayAndMonth(startAt, timeZone, month);
  const last = dayAndMonth(race.raceStartAt, timeZone, month);
  const end = `${last.day} ${last.month}${year ? ` ${last.year}` : ''}`;
  if (first.month !== last.month) {
    return `${first.day} ${first.month} to ${end}`;
  }
  return first.day === last.day ? end : `${first.day} to ${end}`;
}

function dayAndMonth(at: number, timeZone: string, month: 'long' | 'short') {
  const parts = new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month,
    year: 'numeric',
    timeZone,
  }).formatToParts(at);
  function part(type: Intl.DateTimeFormatPartTypes) {
    return parts.find((entry) => entry.type === type)?.value ?? '';
  }
  return { day: part('day'), month: part('month'), year: part('year') };
}
