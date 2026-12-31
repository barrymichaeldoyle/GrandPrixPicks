import { ordinal } from '@grandprixpicks/shared/counts';
import type { NavigationProp } from '@react-navigation/native';
import { useNavigation } from '@react-navigation/native';

import { api, type ConvexId } from '../../integrations/convex/api';
import { useQuery } from '../../integrations/convex/query';
import type { ProfileRoutes, RootTabParamList } from '../../navigation/types';
import { Text, View } from '../../tw';
import { nightTrack } from '../night/classes';
import { NightButton } from '../night/NightButton';
import { StandingRow } from '../StandingRow';
import { NightTitle } from '../ui/Night';

const SHOWN = 5;

function useWeekendBoard(raceId: ConvexId<'races'> | undefined) {
  const board = useQuery(
    api.leaderboards.getCombinedRaceLeaderboard,
    raceId ? { raceId } : 'skip',
  );
  const entries = board?.status === 'visible' ? board.entries : [];
  return { entries, viewer: entries.find((entry) => entry.isViewer) };
}

/** The viewer's weekend in one number: "33, Joint 5th of 11". */
export function WeekendScore({ raceId }: { raceId: ConvexId<'races'> }) {
  const { entries, viewer } = useWeekendBoard(raceId);
  if (!viewer) {
    return null;
  }
  const joint =
    entries.filter((entry) => entry.rank === viewer.rank).length > 1;
  const place = `${joint ? 'Joint ' : ''}${ordinal(viewer.rank)}`;
  return (
    <View
      accessibilityLabel={`${viewer.points} points, ${place} of ${entries.length}`}
      accessible
      className="flex-row items-center gap-3"
    >
      <NightTitle size={76}>{viewer.points}</NightTitle>
      <Text className="text-foreground flex-1 text-[20px] leading-[25px] font-black">
        {place}
        {'\n'}of {entries.length}
      </Text>
    </View>
  );
}

/** How everyone did this weekend: the first five, and the viewer's own lane. */
export function WeekendTable({ raceId }: { raceId: ConvexId<'races'> }) {
  const navigation = useNavigation<NavigationProp<ProfileRoutes>>();
  const tabs = useNavigation<NavigationProp<RootTabParamList>>();
  const { entries, viewer } = useWeekendBoard(raceId);
  if (entries.length === 0) {
    return null;
  }
  const shown = entries.slice(0, SHOWN);
  if (viewer && !shown.includes(viewer)) {
    shown.push(viewer);
  }
  return (
    <View className="gap-3">
      <NightTitle size={30}>Everyone</NightTitle>
      <View className={nightTrack}>
        {shown.map((entry, index) => (
          <StandingRow
            entry={entry}
            key={entry.userId}
            last={index === shown.length - 1}
            leaderPoints={entries[0]?.points}
            onPress={(username) =>
              navigation.navigate('PublicProfile', { username })
            }
          />
        ))}
      </View>
      {entries.length > shown.length ? (
        <NightButton
          label={`See all ${entries.length}`}
          onPress={() =>
            tabs.navigate('LeaderboardTab', {
              screen: 'LeaderboardMain',
              params: { raceId, time: 'weekend' },
            })
          }
          tone="dark"
        />
      ) : null}
    </View>
  );
}
