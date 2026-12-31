import type { Id } from '@convex-generated/dataModel';
import type { CSSProperties } from 'react';

import { displayTeamName } from '@/lib/display';

import { FALLBACK_TEAM_COLOR, TEAM_COLORS } from './DriverBadge';
import type { H2HDriver, H2HMatchup } from './H2HMatchupGrid';
import { CodePlate } from './night/CodePlate';
import { PointsBall } from './night/PointsBall';

interface H2HResultsTableProps {
  matchups: H2HMatchup[];
  /** The viewer's pick per matchup. Empty when signed out. */
  selections: Record<string, Id<'drivers'> | undefined>;
  winners: Record<string, Id<'drivers'> | undefined>;
  pointsByMatchup?: Record<string, number | undefined>;
  /** Adds the viewer's pick column. */
  showViewerColumn: boolean;
  caption: string;
}

/**
 * The settled duels for one session: who won in the first column, who they
 * beat in the second, and the viewer's point in the third. The winner is named
 * by column, so nothing has to be badged.
 */
export function H2HResultsTable({
  matchups,
  selections,
  winners,
  pointsByMatchup = {},
  showViewerColumn,
  caption,
}: H2HResultsTableProps) {
  function driverCell(driver: H2HDriver, isPicked: boolean, muted: boolean) {
    return (
      <div
        className={`flex min-w-0 items-center gap-2 ${muted ? 'opacity-55' : ''}`}
      >
        <CodePlate code={driver.code} team={driver.team} />
        {/*
          Surname on a phone, where a full name truncates mid-word inside a
          ~140px column, and the full name from `sm` up, where the column has
          room to spare and whitespace is the worse use of it. Both forms are
          visible text; the screen-reader name is always the full one.
        */}
        <span
          aria-hidden="true"
          className="min-w-0 truncate text-sm font-semibold text-text"
        >
          <span className="sm:hidden">
            {driver.displayName.split(' ').pop()}
          </span>
          <span className="hidden sm:inline">{driver.displayName}</span>
        </span>
        <span className="sr-only">
          {driver.displayName}
          {isPicked ? ', your pick' : ''}
        </span>
      </div>
    );
  }

  return (
    <div className="night-panel overflow-hidden">
      <table className="w-full table-fixed">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="border-b border-border">
            {/*
              No team column on a phone. It took 28% of the row to repeat what
              each driver's team-colour bar already says, and left the names
              truncating beside it. A screen reader still hears the team: see
              the phone-only label in the winner's cell.
            */}
            <th
              scope="col"
              className="gpp-label hidden px-3 py-2 text-left sm:table-cell sm:w-[22%]"
            >
              Team
            </th>
            <th scope="col" className="gpp-label px-2 py-2 text-left sm:px-3">
              Won
            </th>
            <th scope="col" className="gpp-label px-2 py-2 text-left sm:px-3">
              Beaten
            </th>
            {showViewerColumn && (
              <th
                scope="col"
                className="gpp-label w-16 px-3 py-2 text-right sm:w-24"
              >
                Your pick
              </th>
            )}
          </tr>
        </thead>
        <tbody>
          {matchups.map((matchup) => {
            const winnerId = winners[matchup._id];
            const picked = selections[matchup._id];
            const points = pointsByMatchup[matchup._id] ?? 0;
            const teamColor = TEAM_COLORS[matchup.team] ?? FALLBACK_TEAM_COLOR;
            const teamName = displayTeamName(matchup.team);

            // Order by result rather than by seat, so "who won" is answered
            // by which column the driver is in.
            const [won, beaten] =
              winnerId === matchup.driver2._id
                ? [matchup.driver2, matchup.driver1]
                : [matchup.driver1, matchup.driver2];

            const wasCorrect = picked != null && picked === winnerId;

            return (
              <tr
                key={matchup._id}
                className="border-b border-border last:border-0"
              >
                {/*
                  `aria-label` repeats the visible team name. The cell stays a
                  real table-cell (a flex `th` leaves the table formatting
                  context and `table-fixed` stops governing its column), and
                  the label is what the a11y lint rule can resolve statically
                  from a cell whose only text is an expression.
                */}
                <th
                  scope="row"
                  aria-label={teamName}
                  className="hidden px-3 py-1.5 text-left font-normal sm:table-cell"
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <span
                      className="gpp-team-dot shrink-0"
                      style={{ '--team-colour': teamColor } as CSSProperties}
                      aria-hidden="true"
                    />
                    <span className="min-w-0 truncate text-xs text-text-muted">
                      {teamName}
                    </span>
                  </span>
                </th>
                <td className="px-1 py-1.5 sm:px-2">
                  <span className="sr-only sm:hidden">{teamName}: </span>
                  {driverCell(won, picked === won._id, false)}
                </td>
                <td className="px-1 py-1.5 sm:px-2">
                  {driverCell(beaten, picked === beaten._id, true)}
                </td>
                {showViewerColumn && (
                  <td className="px-3 py-1.5 text-right">
                    {picked == null ? (
                      <span className="text-text-muted" aria-label="No pick">
                        &mdash;
                      </span>
                    ) : (
                      <span className="inline-flex justify-end">
                        <PointsBall points={wasCorrect ? points : 0} />
                        <span className="sr-only">
                          {wasCorrect ? 'Correct' : 'Wrong'}
                        </span>
                      </span>
                    )}
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
