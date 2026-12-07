import { getCircuitForRace } from '@grandprixpicks/shared/circuits';
import {
  getCircuitPieceForRace,
  getRaceNotes,
} from '@grandprixpicks/shared/raceContent';

/**
 * The race weekend page: from 2027, `/races/<slug>` is the one page for a
 * Grand Prix weekend, game and reading together. See
 * `docs/race-weekend-page.md`. 2026 races keep the older race page plus
 * write-up until they retire. The season gate is shared with mobile.
 */
export {
  hasWeekendPage,
  slugHasWeekendPage,
} from '@grandprixpicks/shared/raceContent';

/**
 * Whether a weekend page asks to be indexed: only once its circuit piece has
 * been reviewed. Before that the page is a schedule and an empty results
 * table, the thin templated page the SEO policy exists to keep out of search.
 */
export function isWeekendPageIndexable(raceSlug: string): boolean {
  return getCircuitPieceForRace(raceSlug) !== null;
}

/**
 * When a weekend page's hand-written content was last reviewed (circuit piece
 * or weekend notes, whichever is later), in ms, or null when it has none.
 * The sitemap takes the later of this and the last session run.
 */
export function weekendContentReviewedAt(raceSlug: string): number | null {
  const dates = [getCircuitPieceForRace(raceSlug), getRaceNotes(raceSlug)]
    .map((piece) => piece?.reviewedAt)
    .filter((date): date is string => Boolean(date))
    .map((date) => Date.parse(`${date}T00:00:00Z`));
  return dates.length > 0 ? Math.max(...dates) : null;
}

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
