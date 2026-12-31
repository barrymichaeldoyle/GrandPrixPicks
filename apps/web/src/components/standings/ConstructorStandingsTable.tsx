import { RankDelta } from '@/components/RankDelta';
import {
  StandingsTableFrame,
  TeamCell,
} from '@/components/standings/StandingsTableFrame';
import { gapLabel, type ConstructorRow } from '@/lib/standings';

/** The constructors' championship table, columns matched to the drivers'. */
export function ConstructorStandingsTable({
  constructors,
  season,
  roundsScored,
}: {
  constructors: readonly ConstructorRow[];
  season: number;
  roundsScored: number;
}) {
  return (
    <StandingsTableFrame label={`${season} constructors' championship table`}>
      <table className="night-table w-full min-w-[18rem] table-fixed text-sm">
        <caption className="sr-only">
          {season} Formula 1 World Constructors' Championship standings after
          round {roundsScored}, with each team's position change since the
          previous round, race wins, podium finishes, points and gap to the
          leader.
        </caption>
        <thead>
          <tr className="text-left text-xs font-bold text-text-muted">
            <th scope="col" className="w-11 px-2 py-2.5 sm:w-14 sm:px-3">
              Pos
            </th>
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
              Team
            </th>
            <th
              scope="col"
              className="hidden px-3 py-2.5 text-right sm:table-cell sm:w-20"
            >
              Wins
            </th>
            <th
              scope="col"
              className="hidden px-3 py-2.5 text-right sm:table-cell sm:w-24"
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
          {constructors.map((team) => {
            const gap = team.gapToLeader;
            return (
              <tr key={team.team}>
                <td className="gpp-mono px-2 py-2.5 text-base font-black text-text-soft sm:px-3 sm:text-lg">
                  {team.position}
                </td>
                <td className="hidden px-2 py-2.5 @min-[24rem]:table-cell">
                  <RankDelta delta={team.positionChange} />
                </td>
                <th
                  scope="row"
                  className="px-2 py-2.5 text-left font-normal sm:px-3"
                >
                  <TeamCell team={team.team} />
                </th>
                <td className="gpp-mono hidden px-3 py-2.5 text-right text-text-muted sm:table-cell">
                  {team.wins}
                </td>
                <td className="gpp-mono hidden px-3 py-2.5 text-right text-text-muted sm:table-cell">
                  {team.podiums}
                </td>
                <td className="gpp-mono px-2 py-2.5 text-right text-base font-black text-text sm:px-3 sm:text-lg">
                  {team.points}
                </td>
                <td className="gpp-mono px-2 py-2.5 text-right text-text-muted sm:px-3">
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
