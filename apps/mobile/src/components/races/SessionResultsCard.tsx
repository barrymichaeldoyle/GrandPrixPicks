import { SESSION_LABELS } from '@grandprixpicks/shared/sessions';
import type { SessionType } from '@grandprixpicks/shared/sessions';

import { getTeamColor } from '../../lib/teamColors';
import { DefaultPicksLabel } from '../seasonPicks/DefaultPicksLabel';
import { pickScoreBandClass } from '../../lib/pickScoreBand';
import { Numeral } from '../ui/Numeral';
import { Text, View } from '../../tw';

type ActualEntry = {
  position: number;
  code: string;
  displayName: string;
  team: string | null;
};

type PickEntry = {
  predictedPosition: number;
  actualPosition?: number;
  points: number;
  code: string;
  displayName: string;
};

type SessionResultsCardProps = {
  session: SessionType;
  actual: ActualEntry[];
  pickBreakdown?: PickEntry[];
  totalPoints?: number;
  /** The picks were written at the lock from the viewer's default picks. */
  isDefault?: boolean;
};

export function SessionResultsCard({
  session,
  actual,
  pickBreakdown,
  totalPoints,
  isDefault = false,
}: SessionResultsCardProps) {
  const picks = pickBreakdown
    ?.slice()
    .sort((a, b) => a.predictedPosition - b.predictedPosition);
  return (
    <View className="gap-[2px]">
      <View className="flex-row items-center justify-between gap-2 bg-broadcast-hover px-3 py-3">
        <Text
          accessibilityRole="header"
          className="flex-1 text-base font-bold text-white"
        >
          {SESSION_LABELS[session]}
        </Text>
        {totalPoints != null ? (
          <Text className="text-sm font-bold text-accent">
            Top 5 · {totalPoints}/25
          </Text>
        ) : null}
      </View>
      {actual.map((driver) => (
        <View
          key={driver.position}
          className="min-h-11 flex-row items-center gap-2.5 bg-broadcast-row px-3 py-2"
        >
          <Text className="w-7 text-sm font-bold text-broadcast-muted">
            P{driver.position}
          </Text>
          <View
            className="h-2 w-2 rounded-full"
            style={{ backgroundColor: getTeamColor(driver.team) }}
          />
          <Text className="flex-1 text-sm font-semibold text-white">
            {driver.displayName}
          </Text>
          <Numeral tone="muted" variant="small">
            {driver.code}
          </Numeral>
        </View>
      ))}
      {picks?.length ? (
        <>
          <View className="flex-row items-center gap-1 px-3 pt-3 pb-2">
            <View className="flex-1 flex-row">
              {isDefault ? (
                <DefaultPicksLabel />
              ) : (
                <Text className="text-sm font-semibold text-white">
                  Your picks
                </Text>
              )}
            </View>
            {['Pick', 'Result', 'Pts'].map((label) => (
              <Text
                key={label}
                className="w-12 text-right text-xs text-broadcast-muted"
              >
                {label}
              </Text>
            ))}
          </View>
          {picks.map((pick) => (
            <View
              key={pick.predictedPosition}
              accessible
              accessibilityLabel={`${pick.displayName}, picked P${pick.predictedPosition}, ${pick.actualPosition == null ? 'position unavailable' : `finished P${pick.actualPosition}`}, ${pick.points} ${pick.points === 1 ? 'point' : 'points'}`}
              className="min-h-11 flex-row items-center gap-1 bg-broadcast-row px-3 py-2"
            >
              <Text className="flex-1 text-sm font-semibold text-white">
                {pick.displayName || pick.code}
              </Text>
              <Text className="text-muted w-12 text-right text-sm">
                P{pick.predictedPosition}
              </Text>
              <Text className="w-12 text-right text-sm font-semibold text-white">
                {pick.actualPosition == null ? '—' : `P${pick.actualPosition}`}
              </Text>
              <Text
                className={`w-12 text-right text-sm font-bold ${pickScoreBandClass(pick.points)}`}
              >
                {pick.points > 0 ? `+${pick.points}` : 0}
              </Text>
            </View>
          ))}
        </>
      ) : null}
    </View>
  );
}
