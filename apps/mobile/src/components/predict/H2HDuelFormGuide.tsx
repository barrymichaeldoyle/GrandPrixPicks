import { duelFormGuideRows } from '@grandprixpicks/shared/duelFormGuide';
import type { SessionType } from '@grandprixpicks/shared/sessions';

import { api, type ConvexId } from '../../integrations/convex/api';
import { useQuery } from '../../integrations/convex/query';
import { useArtScale, useIsUpright } from '../../lib/useLayoutClass';
import { Text, View } from '../../tw';
import { nightPanel } from '../night/classes';
import type { H2HDuelMatchup } from './H2HDuelQuestion';

/**
 * The form guide under a duel. Port of web's `H2HDuelFormGuide`, built from
 * the same rows (`duelFormGuideRows`): the pair's head-to-head record this
 * season, then their positions in every session this weekend that has a
 * result. It reports and stops; nothing on it says who to pick.
 *
 * Each figure sits under its own driver's card with the label between them,
 * the better figure in the text colour and the other muted. On an upright
 * screen the cards are stacked, so the driver codes head the columns instead.
 * All three reads are race- or season-wide, so stepping through eleven duels
 * reuses the same subscriptions.
 */
export function H2HDuelFormGuide({
  matchup,
  sessionType,
  raceId,
}: {
  matchup: H2HDuelMatchup;
  /** Undefined when one set of calls covers every open session. */
  sessionType?: SessionType;
  raceId: ConvexId<'races'>;
}) {
  const scale = useArtScale();
  const upright = useIsUpright();
  const battles = useQuery(api.h2h.getTeammateBattles, {});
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

  const figure = 'w-14 text-center text-[17px] font-black';

  return (
    <View
      accessibilityLabel={`Form guide, ${matchup.driver1.code} and ${matchup.driver2.code}`}
      className={`w-full self-center px-3 py-1 ${nightPanel}`}
      style={{ maxWidth: 400 * scale }}
      testID="h2h-duel-form-guide"
    >
      {upright ? (
        <View
          accessibilityElementsHidden
          className="min-h-[30px] flex-row items-center justify-between"
          importantForAccessibility="no-hide-descendants"
        >
          <Text className={`${figure} text-foreground`}>
            {matchup.driver1.code}
          </Text>
          <Text className={`${figure} text-foreground`}>
            {matchup.driver2.code}
          </Text>
        </View>
      ) : null}
      {/* The figures sit under their own card, so the label goes between. */}
      {rows.map((row) => (
        <View
          key={row.key}
          accessibilityLabel={`${row.label}: ${matchup.driver1.code} ${row.values[0]}, ${matchup.driver2.code} ${row.values[1]}`}
          accessible
          className="min-h-[30px] flex-row items-center"
        >
          <Text
            className={`${figure} ${row.edge === 'driver2' ? 'text-muted' : 'text-foreground'}`}
          >
            {row.values[0]}
          </Text>
          <Text
            className="text-muted min-w-0 flex-1 text-center text-[14px] font-bold"
            numberOfLines={1}
          >
            {row.label}
          </Text>
          <Text
            className={`${figure} ${row.edge === 'driver1' ? 'text-muted' : 'text-foreground'}`}
          >
            {row.values[1]}
          </Text>
        </View>
      ))}
    </View>
  );
}
