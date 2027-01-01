import { api } from '@convex-generated/api';
import type { Id } from '@convex-generated/dataModel';

import { duelFormGuideRows } from '@grandprixpicks/shared/duelFormGuide';

import { useQuery } from '@/integrations/convex/query';
import type { SessionType } from '@/lib/sessions';

import type { H2HMatchup } from './H2HMatchupGrid';

/**
 * The form guide under a duel: the pair's head-to-head record this season and
 * their positions in every session this weekend that has a result (practice,
 * then Sprint Quali, Sprint and Qualifying), one line each, in the duel's
 * order.
 *
 * A duel used to be two names and a question. A fan deciding it has the
 * season's record and Friday's times in their head anyway, or opens another
 * tab for them; this puts the same facts under the two panels so the decision
 * is made here. It reports and stops: nothing on it says who to pick (see
 * `duelFormGuideRows`).
 *
 * Each value sits under its own driver's card with the label between them, the
 * better one in the text colour and the other muted. On an upright screen the
 * cards are stacked, so the driver codes head the columns instead.
 *
 * Every read is cached and shared: the season record is the same query the
 * team-mate battles page runs, practice is the same payload the dashboard
 * card subscribes to, and the weekend's positions are one race-wide query,
 * so stepping through eleven duels costs nothing more. Mobile's
 * `H2HDuelFormGuide` reads the same three and the same rows.
 */
export function H2HDuelFormGuide({
  matchup,
  sessionType,
  raceId,
  season,
}: {
  matchup: H2HMatchup;
  /** Undefined when one set of calls covers every open session. */
  sessionType?: SessionType;
  raceId: Id<'races'>;
  /** Omit for the current season. */
  season?: number;
}) {
  const battles = useQuery(
    api.h2h.getTeammateBattles,
    season === undefined ? {} : { season },
  );
  const practice = useQuery(api.practiceResults.getPracticeResultsForRace, {
    raceId,
  });
  const sessions = useQuery(api.results.getWeekendSessionPositions, {
    raceId,
  });

  const rows = duelFormGuideRows({
    driver1: matchup.driver1,
    driver2: matchup.driver2,
    sessionType,
    battle: battles?.teams?.find((team) => team.matchupId === matchup._id),
    practice: practice ?? undefined,
    sessions,
  });

  if (rows.length === 0) {
    return null;
  }

  return (
    <table
      className="mx-auto w-full max-w-[47.5rem] border-collapse text-center"
      data-testid="h2h-duel-form-guide"
    >
      <caption className="sr-only">
        Form guide, {matchup.driver1.displayName} and{' '}
        {matchup.driver2.displayName}
      </caption>
      <thead className="text-base font-black landscape:sr-only">
        <tr>
          <th scope="col">{matchup.driver1.code}</th>
          <th scope="col">
            <span className="sr-only">Measure</span>
          </th>
          <th scope="col">{matchup.driver2.code}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.key} className="text-lg font-black tabular-nums">
            <td
              className={`w-1/4 py-1 ${
                row.edge === 'driver2' ? 'text-text-muted' : 'text-text'
              }`}
            >
              {row.values[0]}
            </td>
            <th
              scope="row"
              className="px-1 py-1 text-sm font-semibold text-text-muted"
            >
              {row.label}
            </th>
            <td
              className={`w-1/4 py-1 ${
                row.edge === 'driver1' ? 'text-text-muted' : 'text-text'
              }`}
            >
              {row.values[1]}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
