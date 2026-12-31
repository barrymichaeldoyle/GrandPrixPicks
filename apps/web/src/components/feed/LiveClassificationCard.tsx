import { api } from '@convex-generated/api';
import {
  liveRaceGap,
  liveSessionType,
  qualifyingSegmentLabel,
  splitLiveOrder,
} from '@grandprixpicks/shared/liveSessionBoard';
import { PRACTICE_SESSION_LABELS } from '@grandprixpicks/shared/practice';

import { CodePlate } from '@/components/night/CodePlate';
import {
  CompactColumns,
  CompactPracticeRow,
} from '@/components/PracticeResultsCard';
import { useQuery } from '@/integrations/convex/query';

/**
 * Session names, in full. The practice three come from the shared map so this
 * card and the practice block cannot drift on what FP2 is called.
 */
const SESSION_LABELS: Record<string, string> = {
  ...PRACTICE_SESSION_LABELS,
  quali: 'Qualifying',
  sprint_quali: 'Sprint Qualifying',
  sprint: 'Sprint',
  race: 'Race',
};

type LiveEntry = {
  driverNumber: number;
  position: number;
  code: string;
  displayName: string;
  team?: string | null;
  bestLapSeconds: number | null;
  knockedOutIn?: 1 | 2;
  /** Sprint and race only, from OpenF1 intervals. */
  gapToLeaderSeconds?: number;
  lapsBehind?: number;
};

/**
 * The running order, told the way the timing sheet tells it: P1 carries the
 * lap, everyone else carries the gap to it.
 *
 * The card used to print `92.079` in every row — raw seconds, six of them, with
 * nothing to compare against. The interval is the fact a reader wants, and
 * `practiceGapOrLap` already owns that rule, so the rows only have to arrive in
 * the shape it reads.
 *
 * A row with no lap yet keeps its place and shows an em dash: on the live feed
 * that means "out on track", which is worth seeing, and dropping the row would
 * renumber the order underneath it.
 */
function withGaps(entries: LiveEntry[]) {
  const leader = entries.find((entry) => entry.bestLapSeconds != null);
  return entries.map((entry) => ({
    position: entry.position,
    code: entry.code,
    displayName: entry.displayName,
    team: entry.team ?? null,
    driverNumber: entry.driverNumber,
    // Nobody is a reserve on a live order: the field is whoever is on track.
    isReserve: false,
    bestLapSeconds: entry.bestLapSeconds ?? undefined,
    gapToLeaderSeconds:
      entry.bestLapSeconds == null || leader?.bestLapSeconds == null
        ? undefined
        : entry.bestLapSeconds - leader.bestLapSeconds,
  }));
}

/**
 * Who a finished qualifying segment knocked out, in classified order.
 *
 * They are a wrapped line of badges rather than more timing rows: their laps
 * are from a segment that is over, and a gap measured to the current leader
 * would compare two different sessions' worth of track.
 */
function KnockoutRow({
  label,
  entries,
}: {
  label: string;
  entries: LiveEntry[];
}) {
  return (
    <div className="border-t border-ink px-4 py-3">
      <h3 className="font-black">{label}</h3>
      <ul className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1.5">
        {entries.map((entry) => (
          <li key={entry.driverNumber} className="flex items-center gap-1.5">
            <span className="text-sm font-bold text-text-soft tabular-nums">
              {entry.position}
            </span>
            <span title={entry.displayName} className="inline-flex">
              <CodePlate code={entry.code} team={entry.team} size="sm" />
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * The session currently on track, above the feed.
 *
 * Deliberately the practice block's card: same chrome, same eyebrow, the same
 * `CompactPracticeRow` with its team bar and driver badge, the same two-column
 * split. A classification is a classification whether it is final or still
 * moving, and the previous card said otherwise — a plain grey list of names and
 * unformatted seconds, with no team colour anywhere on it, sitting directly
 * above a practice block built the other way.
 *
 * What is different is the one thing that actually differs: this order is not
 * final. That is the red dot beside "Live", and the line under the rows.
 */
export function LiveClassificationCard() {
  const live = useQuery(api.liveClassification.current, {});
  if (!live?.entries.length) {
    return null;
  }
  const { top, knockouts } = splitLiveOrder(
    live.entries as LiveEntry[],
    // The whole field: a fight for P12 is still a fight someone is watching.
    Infinity,
  );
  const entries = withGaps(top);
  // A race is ordered by track position, not lap time, so its rows carry the
  // gap to the leader instead of the practice lap-or-gap figure.
  const racing = liveSessionType(live.sessionType) !== null;
  const gapFor = new Map(
    top.map((entry) => [entry.driverNumber, liveRaceGap(entry)]),
  );
  const label = SESSION_LABELS[live.sessionType] ?? live.sessionType;
  const segment =
    'phase' in live && live.phase !== undefined
      ? qualifyingSegmentLabel(live.sessionType, live.phase)
      : null;

  return (
    <section
      aria-labelledby="dashboard-live-heading"
      data-testid="dashboard-live"
      className="night-panel overflow-hidden"
    >
      <div className="flex items-center justify-between gap-3 border-b border-ink px-4 py-3">
        <h2
          id="dashboard-live-heading"
          className="text-xl leading-tight font-black"
        >
          {label}
          {segment ? (
            <span className="ml-2 text-text-soft">{segment}</span>
          ) : null}
        </h2>
        <p className="flex items-center gap-2 font-black">
          {/* The one mark that says this order is still moving. `motion-safe`
              because a pulsing dot beside live figures is exactly what someone
              who asked for reduced motion did not want. */}
          <span
            aria-hidden
            className="size-2.5 rounded-full bg-racing-red motion-safe:animate-pulse"
          />
          Live
        </p>
      </div>
      <CompactColumns
        entries={entries}
        getKey={(entry) => entry.driverNumber}
        renderRow={(entry) => (
          <CompactPracticeRow
            entry={entry}
            size="md"
            gutter="card"
            figure={racing ? gapFor.get(entry.driverNumber) : undefined}
          />
        )}
      />
      {knockouts.map((group) => (
        <KnockoutRow
          key={group.segment}
          label={`Out in ${qualifyingSegmentLabel(live.sessionType, group.segment)}`}
          entries={group.entries}
        />
      ))}
      <p className="border-t border-ink px-4 py-3 text-sm text-text-muted">
        Live timing can change, including after the flag.
      </p>
    </section>
  );
}
