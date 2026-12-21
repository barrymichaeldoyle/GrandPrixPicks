import { getCircuitForRace } from '@grandprixpicks/shared/circuits';
import { hasWeekendPage } from '@grandprixpicks/shared/weekendPage';

/**
 * The race weekend page: from 2027, `/races/<slug>` is the one page for a
 * Grand Prix weekend, game and reading together. See
 * `docs/race-weekend-page.md`. 2026 races keep the older race page plus
 * write-up until they retire. The season gate is shared with mobile.
 *
 * Whether a weekend page is indexed, and when its writing was reviewed, are
 * in `raceWeekendIndexing.ts`: both read the writing itself, and this file is
 * in the client's first download.
 */
export {
  hasWeekendPage,
  slugHasWeekendPage,
} from '@grandprixpicks/shared/weekendPage';

function slugify(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

/**
 * The year-less names a race answers to: its own slug without the season
 * ("australia"), its circuit ("albert-park") and the circuit's city
 * ("melbourne"). Derived, so a new venue gets them without a table.
 */
export function raceAliases(raceSlug: string): ReadonlySet<string> {
  const aliases = new Set([raceSlug.replace(/-\d{4}$/, '')]);
  const circuit = getCircuitForRace(raceSlug);
  if (circuit) {
    aliases.add(circuit.slug);
    aliases.add(slugify(circuit.locality));
  }
  return aliases;
}

/**
 * Where `/races/<alias>` should 301: the next race that answers to the alias,
 * or failing that the most recent. Null when nothing does, or when the slug
 * already carries a season (a real race slug that does not exist is a 404,
 * not a guess).
 */
export function resolveRaceAlias(
  alias: string,
  races: readonly {
    slug: string;
    status: string;
    raceStartAt: number;
  }[],
): string | null {
  const key = alias.toLowerCase();
  if (/-\d{4}$/.test(key)) {
    return null;
  }
  const matches = races
    .filter(
      (race) => race.status !== 'cancelled' && raceAliases(race.slug).has(key),
    )
    .sort((a, b) => a.raceStartAt - b.raceStartAt);
  const next = matches.find((race) => race.status !== 'finished');
  return (next ?? matches.at(-1))?.slug ?? null;
}

/**
 * Where a retired race page 301s, or null while it stays live.
 *
 * A pre-weekend-page race (2026) retires as soon as any weekend page is on the
 * calendar: it goes to the weekend page at the same venue, matched on any
 * name both answer to (so `madrid-2026` finds `spain-2027` through the
 * Madring), or to `/races` when the venue is not on the new calendar. See
 * "2026 pages" in `docs/race-weekend-page.md`.
 *
 * Only the 2026 pages retire this way. Every 2027 page has a reviewed circuit
 * piece (`calendar2027.test.ts`), so each target is indexed; a later season's
 * hand-over has to check that before reusing this.
 *
 * Test scenario races (`scenario-…`, seeded by `testingScenarios.ts` on dev)
 * never retire: they are 2026 races at no real venue, so they would all 301
 * to /races and every e2e test that opens one would land on the calendar.
 */
export function retiredRaceTarget(
  race: { slug: string; season: number },
  races: readonly { slug: string; season: number; status: string }[],
): { raceSlug: string } | '/races' | null {
  if (hasWeekendPage(race) || race.slug.startsWith('scenario-')) {
    return null;
  }
  const weekendPages = races.filter(
    (candidate) =>
      hasWeekendPage(candidate) &&
      candidate.season > race.season &&
      candidate.status !== 'cancelled',
  );
  if (weekendPages.length === 0) {
    return null;
  }
  const names = raceAliases(race.slug);
  const sameVenue = weekendPages
    .filter((candidate) =>
      [...raceAliases(candidate.slug)].some((name) => names.has(name)),
    )
    .sort((a, b) => a.season - b.season)[0];
  return sameVenue ? { raceSlug: sameVenue.slug } : '/races';
}

type StatusRace = {
  status: string;
  hasSprint?: boolean;
  fp1StartAt?: number;
  fp2StartAt?: number;
  fp3StartAt?: number;
  sprintQualiStartAt?: number;
  sprintStartAt?: number;
  qualiStartAt?: number;
  raceStartAt: number;
};

/** How long a session is treated as running once it starts, absent a feed. */
const RUNNING_FOR_MS = { practice: 60, short: 60, race: 120 } as const;

function minutes(key: keyof typeof RUNNING_FOR_MS): number {
  return RUNNING_FOR_MS[key] * 60_000;
}

function weekendTimeline(race: StatusRace) {
  const rows: { label: string; startsAt?: number; runsFor: number }[] =
    race.hasSprint
      ? [
          {
            label: 'Practice 1',
            startsAt: race.fp1StartAt,
            runsFor: minutes('practice'),
          },
          {
            label: 'Sprint Qualifying',
            startsAt: race.sprintQualiStartAt,
            runsFor: minutes('short'),
          },
          {
            label: 'Sprint',
            startsAt: race.sprintStartAt,
            runsFor: minutes('short'),
          },
          {
            label: 'Qualifying',
            startsAt: race.qualiStartAt,
            runsFor: minutes('short'),
          },
          {
            label: 'Grand Prix',
            startsAt: race.raceStartAt,
            runsFor: minutes('race'),
          },
        ]
      : [
          {
            label: 'Practice 1',
            startsAt: race.fp1StartAt,
            runsFor: minutes('practice'),
          },
          {
            label: 'Practice 2',
            startsAt: race.fp2StartAt,
            runsFor: minutes('practice'),
          },
          {
            label: 'Practice 3',
            startsAt: race.fp3StartAt,
            runsFor: minutes('practice'),
          },
          {
            label: 'Qualifying',
            startsAt: race.qualiStartAt,
            runsFor: minutes('short'),
          },
          {
            label: 'Grand Prix',
            startsAt: race.raceStartAt,
            runsFor: minutes('race'),
          },
        ];
  return rows.filter(
    (row): row is { label: string; startsAt: number; runsFor: number } =>
      row.startsAt !== undefined,
  );
}

function formatUntil(ms: number): string {
  const totalMinutes = Math.max(1, Math.ceil(ms / 60_000));
  const days = Math.floor(totalMinutes / 1440);
  const hours = Math.floor((totalMinutes % 1440) / 60);
  const minutes = totalMinutes % 60;
  if (days > 0) {
    return hours > 0 ? `${days}d ${hours}h` : `${days}d`;
  }
  if (hours > 0) {
    return minutes > 0 ? `${hours}h ${minutes}m` : `${hours}h`;
  }
  return `${minutes}m`;
}

/**
 * The header's one line about where the weekend is: "Qualifying in 2d 4h",
 * "Practice 2 is on", "Kimi Antonelli won". Names the session the same way
 * the schedule below does. Null when there is nothing to add to the date.
 */
export function weekendStatusLine({
  race,
  now,
  winner,
}: {
  race: StatusRace;
  now: number;
  /** The race classification's P1, once published. */
  winner?: string | null;
}): string | null {
  if (race.status === 'cancelled') {
    return 'Called off';
  }
  if (winner) {
    return `${winner} won`;
  }
  const timeline = weekendTimeline(race);
  const running = timeline.find(
    (row) => row.startsAt <= now && now < row.startsAt + row.runsFor,
  );
  if (running) {
    return `${running.label} is on`;
  }
  const next = timeline.find((row) => row.startsAt > now);
  if (next) {
    return `${next.label} in ${formatUntil(next.startsAt - now)}`;
  }
  return race.status === 'finished' ? null : 'Waiting for the official result';
}
