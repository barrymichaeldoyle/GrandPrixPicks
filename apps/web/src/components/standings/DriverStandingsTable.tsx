import { RankDelta } from '@/components/RankDelta';
import {
  DriverCell,
  StandingsTableFrame,
} from '@/components/standings/StandingsTableFrame';
import { displayTeamName } from '@/lib/display';
import { gapLabel, type DriverRow } from '@/lib/standings';

/**
 * The drivers' championship table.
 *
 * Every fact a row states lives in its own cell. The old table folded the team
 * and the win count into the driver cell on phones, which read out as one run
 * of text ("ANTKimi AntonelliMercedes · 6 wins") to anything that does not
 * apply the stylesheet: assistive tech, and every crawler that reads the
 * markup rather than the render. Columns that a phone cannot fit are hidden
 * instead, and the table scrolls in a labelled region so they stay reachable.
 */
export function DriverStandingsTable({
  drivers,
  season,
  roundsScored,
  footnoteIds,
}: {
  drivers: readonly DriverRow[];
  season: number;
  roundsScored: number;
  /** Drivers that carry a mid-season move footnote, by driver id. */
  footnoteIds: ReadonlyMap<string, string>;
}) {
  return (
    <StandingsTableFrame label={`${season} drivers' championship table`}>
      <table className="night-table w-full min-w-[18rem] table-fixed text-sm">
        <caption className="sr-only">
          {season} Formula 1 World Drivers' Championship standings after round{' '}
          {roundsScored}, with each driver's position change since the previous
          round, team, race wins, podium finishes, points and gap to the leader.
        </caption>
        <thead>
          <tr className="text-left text-xs font-bold text-text-muted">
            <th scope="col" className="w-11 px-2 py-2.5 sm:w-14 sm:px-3">
              Pos
            </th>
            {/* Named in full for a screen reader; the column itself is three
                characters wide and the glyphs in it say the same thing. */}
            <th
              scope="col"
              className="hidden w-10 px-2 py-2.5 sm:w-16 @min-[24rem]:table-cell"
            >
              <span aria-hidden>+/−</span>
              <span className="sr-only">
                Position change since the previous round
              </span>
            </th>
            <th scope="col" className="px-2 py-2.5 sm:px-3">
              Driver
            </th>
            <th
              scope="col"
              className="hidden px-3 py-2.5 md:table-cell md:w-36 lg:w-40"
            >
              Team
            </th>
            <th
              scope="col"
              className="hidden px-3 py-2.5 text-right lg:table-cell lg:w-20"
            >
              Wins
            </th>
            <th
              scope="col"
              className="hidden px-3 py-2.5 text-right lg:table-cell lg:w-24"
            >
              Podiums
            </th>
            <th
              scope="col"
              className="w-14 px-2 py-2.5 text-right sm:w-20 sm:px-3"
            >
              <abbr title="Championship points">Pts</abbr>
            </th>
            <th
              scope="col"
              aria-label="Points behind the leader"
              className="w-12 px-2 py-2.5 text-right sm:w-20 sm:px-3"
            >
              Gap
            </th>
          </tr>
        </thead>
        <tbody>
          {drivers.map((driver) => {
            const footnoteId = footnoteIds.get(driver.driverId as string);
            const gap = driver.gapToLeader;
            return (
              <tr key={driver.driverId}>
                <td className="gpp-mono px-2 py-2.5 text-base font-black text-text-soft sm:px-3 sm:text-lg">
                  {driver.position}
                </td>
                <td className="hidden px-2 py-2.5 @min-[24rem]:table-cell">
                  <RankDelta delta={driver.positionChange} />
                </td>
                <th
                  scope="row"
                  className="py-2.5 pl-2 text-left font-normal sm:px-3"
                >
                  <DriverCell
                    code={driver.code}
                    team={driver.team}
                    nationality={driver.nationality}
                    name={
                      <>
                        {driver.displayName}
                        {footnoteId ? (
                          <a
                            href={`#${footnoteId}`}
                            className="ml-0.5 align-super text-xs text-accent underline-offset-2 hover:underline"
                          >
                            <span aria-hidden>†</span>
                            <span className="sr-only">
                              Changed team mid-season: see the note below the
                              table
                            </span>
                          </a>
                        ) : null}
                      </>
                    }
                  />
                </th>
                <td className="hidden px-3 py-2.5 text-text-muted md:table-cell">
                  {driver.team ? displayTeamName(driver.team) : '—'}
                </td>
                <td className="gpp-mono hidden px-3 py-2.5 text-right text-text-muted lg:table-cell">
                  {driver.wins}
                </td>
                <td className="gpp-mono hidden px-3 py-2.5 text-right text-text-muted lg:table-cell">
                  {driver.podiums}
                </td>
                <td className="gpp-mono px-2 py-2.5 text-right text-base font-black text-text sm:px-3 sm:text-lg">
                  {driver.points}
                </td>
                <td className="gpp-mono py-2.5 pr-2 text-right text-text-muted sm:px-3">
                  {gapLabel(gap)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </StandingsTableFrame>
  );
}
