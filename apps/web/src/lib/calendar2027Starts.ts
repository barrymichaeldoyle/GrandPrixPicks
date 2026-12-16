import {
  F1_RACES_2027,
  type RaceSeed,
} from '@grandprixpicks/shared/raceCalendar2027';
import { getRaceTimeZoneFromSlug } from '@grandprixpicks/shared/raceTimezones';
import { createServerFn } from '@tanstack/react-start';

/**
 * A session's start as the FIA prints it: weekday and 24-hour clock in the
 * circuit's own time zone. The zone is explicit, so the server and the browser
 * print the same thing.
 */
export function localStart(iso: string, slug: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone: getRaceTimeZoneFromSlug(slug) ?? 'UTC',
  }).format(new Date(iso));
}

/** The race's name as the tables print it: "Saudi Arabian GP". */
export function shortName(race: RaceSeed): string {
  return race.name.replace(/ Grand Prix$/, ' GP');
}

/**
 * The FAQ's answer on race start times, built from the same data as the
 * table so the two cannot disagree: the usual local start, then every race
 * off it ("Las Vegas GP Sat 20:00" when it is not a Sunday).
 */
function raceStartsAnswer(): string {
  const starts = F1_RACES_2027.map((race) => {
    const [day, clock] = localStart(race.raceDate, race.slug).split(' ');
    return { race, day, clock };
  });
  const counts = new Map<string, number>();
  for (const { clock } of starts) {
    counts.set(clock, (counts.get(clock) ?? 0) + 1);
  }
  const usual = [...counts.entries()].sort((a, b) => b[1] - a[1])[0][0];
  const others = starts
    .filter((start) => start.clock !== usual || start.day !== 'Sun')
    .map(
      ({ race, day, clock }) =>
        `${shortName(race)} ${day === 'Sun' ? '' : `${day} `}${clock}`,
    );
  const listed =
    others.length > 1
      ? `${others.slice(0, -1).join(', ')} and ${others.at(-1)}`
      : others.join('');
  return `${starts.length - others.length} of the ${starts.length} races start at ${usual} local time on Sunday. The others: ${listed}.`;
}

const fetchRaceStartsAnswer = createServerFn({ method: 'GET' }).handler(
  (): string => raceStartsAnswer(),
);

/**
 * The start-times answer, for `/f1-2027-calendar`'s loader. Served, because
 * the route's `head` prints it in the FAQ schema and whatever `head` needs is
 * in every visitor's first download: answering it there put the whole 2027
 * calendar in that download, for one page.
 */
export function loadRaceStartsAnswer(): Promise<string> {
  return fetchRaceStartsAnswer();
}
