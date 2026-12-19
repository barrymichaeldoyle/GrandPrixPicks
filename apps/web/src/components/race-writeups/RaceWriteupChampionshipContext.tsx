import { api } from '@convex-generated/api';
import { Link } from '@tanstack/react-router';
import type { FunctionReturnType } from 'convex/server';
import { ArrowRight } from 'lucide-react';

import { DriverBadge } from '@/components/DriverBadge';
import { ExternalSource } from '@/components/race-writeups/ExternalSource';
import { RaceNameLink } from '@/components/race-writeups/RaceNameLink';
import { RACE_WRITEUP_SECTION_HEADING } from '@/components/race-writeups/RaceWriteupSection';
import { reviewedStamp } from '@/lib/lastReviewed';

type Championship = FunctionReturnType<
  typeof api.f1Standings.getF1Championship
>;
type SeasonRace = FunctionReturnType<
  typeof api.races.listCurrentSeason
>['races'][number];

/** "Russell", "Russell and Hamilton", "Russell, Hamilton and Norris". */
function formatList(names: readonly string[]): string {
  if (names.length <= 1) {
    return names[0] ?? '';
  }
  return `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
}

/**
 * The drivers' championship as it stands before a write-up's race.
 *
 * Three of the write-ups carried their own copy of this, markup for markup,
 * and two of those also re-implemented the pending-races sentence and the
 * race-name link underneath it. The numbers are read from
 * `f1Standings.getF1Championship` on every one of them, so the copies could
 * not disagree about the standings; what they could and did disagree about is
 * everything around them, which is how one section ended up naming its venue
 * in the heading and one ended up citing a source the other three did not.
 *
 * `races` and `thisRound` are optional together. A page that loads the season
 * gets the sentence about rounds still to be scored, which is what a write-up
 * published weeks early needs; a page for the weekend that is actually running
 * has nothing pending to say and should not fetch a season to find that out.
 */
export function RaceWriteupChampionshipContext({
  championship,
  races,
  thisRound,
  venueName,
  sourceUrl,
}: {
  championship: Championship;
  races?: readonly SeasonRace[];
  thisRound?: number;
  venueName: string;
  /** Cited under the table where a page attributes the standings. */
  sourceUrl?: string;
}) {
  const drivers = championship.drivers.slice(0, 6);
  const leader = drivers[0];
  const second = drivers[1];
  if (!leader || !second) {
    return null;
  }

  const gap = leader.points - second.points;
  // Everyone level with the driver in second, named together. Position 2 can
  // be decided on countback — Russell over Hamilton on wins at Monza, both on
  // 183 — and a sentence that names only the driver the tiebreak happened to
  // favour reports a gap to one of two drivers equally close to the lead.
  const chasers = championship.drivers.filter(
    (driver) => driver.points === second.points,
  );
  const chaserNames = chasers.map((driver) => driver.displayName);
  const pendingRaces =
    races && thisRound !== undefined
      ? races
          .filter(
            (race) =>
              race.round > championship.roundsScored &&
              race.round < thisRound &&
              race.status !== 'cancelled',
          )
          .sort((a, b) => a.round - b.round)
      : [];

  // Points still available after the rounds already scored: 25 for each
  // remaining race, 8 for each remaining sprint. Only known when the page
  // loads the season. A lead bigger than that is a title already decided, and
  // "leads by 111 points" with 75 left undersold the one fact that mattered.
  const pointsLeft = races
    ? races
        .filter(
          (race) =>
            race.round > championship.roundsScored &&
            race.status !== 'cancelled',
        )
        .reduce((total, race) => total + 25 + (race.hasSprint ? 8 : 0), 0)
    : null;
  const decided = pointsLeft !== null && gap > pointsLeft;

  return (
    <section className="py-8 sm:py-16" aria-labelledby="championship-context">
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div>
          <h2
            id="championship-context"
            className={RACE_WRITEUP_SECTION_HEADING}
          >
            Championship standings
          </h2>
          <p className="gpp-reading-copy mt-4 text-text-muted">
            {decided ? (
              <>
                {leader.displayName} has won the {championship.season}{' '}
                drivers&rsquo; title: {gap} points clear of{' '}
                {formatList(chaserNames)} after {championship.roundsScored}{' '}
                rounds, with {pointsLeft} left to score.
              </>
            ) : (
              <>
                After {championship.roundsScored}{' '}
                {championship.roundsScored === 1 ? 'round' : 'rounds'},{' '}
                {leader.displayName} leads the drivers&rsquo; table by {gap}{' '}
                {gap === 1 ? 'point' : 'points'} from {formatList(chaserNames)}
                {chasers.length > 1 ? `, level on ${second.points}` : ''}.
              </>
            )}
            {pendingRaces.length > 0 ? (
              <>
                {' '}
                {pendingRaces.length > 3 ? (
                  <>{pendingRaces.length} rounds</>
                ) : (
                  <>
                    The <RaceList races={pendingRaces} />
                  </>
                )}{' '}
                still {pendingRaces.length === 1 ? 'has' : 'have'} to be scored,
                so this table will change before {venueName}.
              </>
            ) : null}
          </p>
          {pendingRaces.length > 3 ? (
            <details className="mt-3 text-sm text-text-muted">
              <summary className="min-h-11 cursor-pointer content-center rounded-sm font-medium text-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">
                Unscored rounds
              </summary>
              <ul className="mt-2 space-y-2">
                {pendingRaces.map((race) => (
                  <li key={race.slug}>
                    <RaceNameLink race={race} />
                  </li>
                ))}
              </ul>
            </details>
          ) : null}
          <Link
            to="/f1-standings"
            className="mt-4 inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-text underline decoration-border-strong underline-offset-4 hover:decoration-text"
          >
            View full {championship.season} standings{' '}
            <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
        </div>
        <div className="border border-border bg-surface">
          <div className="flex justify-between border-b border-border px-4 py-3">
            <h3 className="font-title font-medium text-text">Drivers</h3>
            <span className="gpp-mono text-xs text-text-muted">
              After {championship.roundsScored}{' '}
              {championship.roundsScored === 1 ? 'round' : 'rounds'}
            </span>
          </div>
          <ol aria-label="Top six drivers">
            {drivers.map((driver) => (
              <li
                key={driver.driverId}
                className="grid grid-cols-[1.25rem_auto_1fr_auto] items-center gap-2 border-b border-border/60 px-4 py-2.5 last:border-b-0"
              >
                <span className="gpp-mono text-sm text-text-muted">
                  {driver.position}
                </span>
                <DriverBadge
                  code={driver.code}
                  team={driver.team}
                  displayName={driver.displayName}
                  number={driver.number}
                  nationality={driver.nationality}
                  size="sm"
                  prerenderTooltip={false}
                />
                {/* Wraps rather than truncates: with text spacing raised
                    (WCAG 1.4.12) at 320px, an ellipsis cut most names. */}
                <span className="min-w-0 text-sm wrap-break-word text-text">
                  {driver.displayName}
                </span>
                <span className="gpp-mono text-sm text-text">
                  {driver.points} pts
                </span>
              </li>
            ))}
          </ol>
          <p className="border-t border-border px-4 py-3 text-xs leading-5 text-text-muted">
            Scored through round {championship.roundsScored}
            {championship.lastUpdated
              ? `, updated ${reviewedStamp(championship.lastUpdated)}`
              : ''}
            .{sourceUrl ? ' ' : null}
            {sourceUrl ? (
              <ExternalSource href={sourceUrl}>Source</ExternalSource>
            ) : null}
          </p>
        </div>
      </div>
    </section>
  );
}

function RaceList({ races }: { races: readonly SeasonRace[] }) {
  return races.map((race, index) => (
    <span key={race.slug}>
      {index > 0 ? (index === races.length - 1 ? ' and the ' : ', the ') : null}
      <RaceNameLink race={race} />
    </span>
  ));
}
