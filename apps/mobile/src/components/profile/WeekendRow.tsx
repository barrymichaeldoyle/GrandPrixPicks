import { pairingsForRound } from '@grandprixpicks/shared/teams';
import type { NavigationProp } from '@react-navigation/native';
import { useNavigation } from '@react-navigation/native';
import type { FunctionReturnType } from 'convex/server';
import { memo } from 'react';

import type { api } from '../../integrations/convex/api';
import { routePushUrl } from '../../lib/pushRouting';
import { placeName } from '../../lib/raceNames';
import type { HomeStackParamList } from '../../navigation/types';
import { Pressable, Text, View } from '../../tw';
import { CodePlate } from '../night/CodePlate';
import { PointsBall } from '../night/PointsBall';
import { DefaultPicksLabel } from '../seasonPicks/DefaultPicksLabel';
import { FlagImage } from '../ui/FlagImage';

export type PlayedWeekend = FunctionReturnType<
  typeof api.predictions.getUserPredictionHistory
>[number];

/** The race where it has a score, or the last session that has. */
const SESSION_CHOICE = ['race', 'quali', 'sprint', 'sprint_quali'] as const;

/** The team a driver raced for that weekend, which may not be today's. */
function teamAt(code: string, weekend: PlayedWeekend): string | undefined {
  return pairingsForRound(
    weekend.raceRound,
    new Date(weekend.raceDate).getUTCFullYear(),
  ).find((pair) => pair.driver1Code === code || pair.driver2Code === code)
    ?.team;
}

/** One weekend a player finished: their points, their place and five picks. */
export const WeekendRow = memo(function WeekendRow({
  weekend,
}: {
  weekend: PlayedWeekend;
}) {
  const navigation = useNavigation<NavigationProp<HomeStackParamList>>();
  const shown = SESSION_CHOICE.map((type) => weekend.sessions[type]).find(
    (session) => session && !session.isHidden && session.breakdown,
  );
  const usedDefaults = Object.values(weekend.sessions).some(
    (session) => session?.isDefault,
  );
  const place = placeName(weekend.raceName);

  function openRace() {
    // The leaderboard's stack has no race page, so from there it opens Home's.
    if (navigation.getState()?.routeNames.includes('RaceDetail')) {
      navigation.navigate('RaceDetail', { raceSlug: weekend.raceSlug });
    } else {
      routePushUrl(`/races/${weekend.raceSlug}`);
    }
  }

  return (
    <Pressable
      accessibilityLabel={[
        place,
        `${weekend.totalPoints} ${weekend.totalPoints === 1 ? 'point' : 'points'}`,
        weekend.top5Rank ? `P${weekend.top5Rank}` : null,
        ...(shown?.picks.map(
          (pick) => `${pick.code} ${pointsFor(shown, pick.driverId)}`,
        ) ?? []),
      ]
        .filter(Boolean)
        .join(', ')}
      accessibilityRole="button"
      className="gap-2 rounded-lg border-4 border-ink bg-panel px-3 pt-2.5 pb-3 active:bg-row-hover"
      onPress={openRace}
    >
      <View className="min-h-[32px] flex-row flex-wrap items-center gap-x-2.5 gap-y-1">
        <FlagImage raceSlug={weekend.raceSlug} />
        <Text className="text-foreground min-w-0 grow text-[19px] leading-[23px] font-black">
          {place}
        </Text>
        {weekend.top5Rank ? (
          <Text className="text-muted text-[17px] font-black">
            P{weekend.top5Rank}
          </Text>
        ) : null}
        <Text
          className="text-foreground min-w-[38px] text-right text-[25px] leading-[28px] font-black"
          maxFontSizeMultiplier={1.2}
        >
          {weekend.totalPoints}
        </Text>
      </View>
      {usedDefaults ? (
        <View className="flex-row">
          <DefaultPicksLabel />
        </View>
      ) : null}
      {shown ? (
        <View className="flex-row gap-1.5">
          {shown.picks.map((pick) => (
            <View className="flex-1 items-center" key={pick.driverId}>
              <CodePlate
                code={pick.code}
                size="sm"
                style={{ alignSelf: 'stretch', minHeight: 34, minWidth: 0 }}
                team={teamAt(pick.code, weekend)}
              />
              <PointsBall
                points={pointsFor(shown, pick.driverId)}
                size="sm"
                style={{ marginTop: -5 }}
              />
            </View>
          ))}
        </View>
      ) : null}
    </Pressable>
  );
});

function pointsFor(
  session: NonNullable<PlayedWeekend['sessions']['race']>,
  driverId: string,
): number {
  return (
    session.breakdown?.find((item) => item.driverId === driverId)?.points ?? 0
  );
}
