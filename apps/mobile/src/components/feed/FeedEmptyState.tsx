import type { NavigationProp } from '@react-navigation/native';
import { useNavigation } from '@react-navigation/native';
import { useState } from 'react';

import type { ConvexId } from '../../integrations/convex/api';
import { api } from '../../integrations/convex/api';
import { useQuery } from '../../integrations/convex/query';
import type { RootTabParamList } from '../../navigation/types';
import { Pressable, Text, View } from '../../tw';
import { PlayerHelmet } from '../night/Helmet';
import { FollowButton } from '../ui/FollowButton';
import { feedPanel } from './FeedPanel';

/**
 * What a signed-in player sees under the picks card when the activity stream
 * has nothing in it, following web's `FeedContent` branches:
 *
 * - league-mates to follow: already on screen in `SuggestedFollowsSection`, so
 *   nothing here, rather than the same three people twice;
 * - following nobody: the season's top players, with a Follow button each;
 * - following people who have not scored yet: one line saying so.
 */
export function FeedEmptyState() {
  const navigation = useNavigation<NavigationProp<RootTabParamList>>();
  const followedIds = useQuery(api.follows.getViewerFollowedIds, {});
  const suggested = useQuery(api.follows.getSuggestedLeagueMembersToFollow, {
    limit: 3,
  });
  const topPlayers = useQuery(api.leaderboards.getCombinedSeasonLeaderboard, {
    limit: 6,
  });
  // The board around the player beats the top of it; the top is for a player
  // with no rank yet. Same order as web's `FeedContent`.
  const nearYou = useQuery(api.follows.getPlayersNearYou, { limit: 5 });

  /*
   * Which branch this mount settled on, held once chosen. Following the first
   * player in the list would otherwise swap the list for "Nothing here yet"
   * under the reader's thumb, before they reach the second Follow button.
   * The list goes when the feed fills and this component unmounts.
   */
  const [mode, setMode] = useState<'none' | 'quiet' | 'discover'>();
  if (
    mode === undefined &&
    followedIds !== undefined &&
    suggested !== undefined
  ) {
    // Guarded render-time state adjustment, as `SuggestedFollowsSection` does.
    // oxlint-disable-next-line react/set-state-in-effect
    setMode(
      suggested.length > 0
        ? 'none'
        : followedIds.length > 0
          ? 'quiet'
          : 'discover',
    );
  }

  if (mode === undefined || mode === 'none') {
    return null;
  }

  if (mode === 'quiet') {
    return (
      <View className={`p-4 ${feedPanel}`}>
        <Text className="text-foreground text-center text-[17px] font-black">
          Nothing here yet
        </Text>
      </View>
    );
  }

  const nearby = (nearYou ?? []).map((player) => ({
    userId: player._id,
    username: player.username,
    rank: player.rank,
    points: player.points,
    helmetColor: player.helmetColor,
    carColor: player.carColor,
    accessory: player.accessory,
  }));
  const top =
    nearby.length > 0
      ? nearby
      : (topPlayers?.entries ?? [])
          .filter((player) => !player.isViewer)
          .slice(0, 5);

  return (
    <View className={feedPanel}>
      <View className="gap-1 px-3 pt-3 pb-3">
        <Text
          accessibilityRole="header"
          className="text-foreground text-[21px] leading-[25px] font-black"
        >
          You’re not following anyone yet
        </Text>
        <Text className="text-foreground text-[16px] leading-[22px]">
          Follow players to see their picks and results here.
        </Text>
      </View>
      {top.map((player) => (
        <View
          className="min-h-[56px] flex-row items-center gap-2.5 border-t-[3px] border-ink bg-row-hover px-3 py-2"
          key={String(player.userId)}
        >
          <Pressable
            accessibilityLabel={`${player.username}, rank ${player.rank}, ${player.points} points`}
            accessibilityRole="button"
            className="min-w-0 flex-1 flex-row items-center gap-2.5"
            onPress={() =>
              navigation.navigate('HomeTab', {
                screen: 'PublicProfile',
                params: { username: player.username },
              })
            }
          >
            <PlayerHelmet player={player} size={34} />
            <View className="min-w-0 flex-1">
              <Text
                className="text-foreground text-[17px] leading-[21px] font-bold"
                numberOfLines={1}
              >
                {player.username}
              </Text>
              <Text className="text-muted text-[14px]" numberOfLines={1}>
                {`P${player.rank}, ${player.points} points`}
              </Text>
            </View>
          </Pressable>
          <FollowButton
            compact
            followeeId={player.userId as ConvexId<'users'>}
            source="feed_empty_state"
          />
        </View>
      ))}
      <Pressable
        accessibilityRole="button"
        className="min-h-[52px] items-center justify-center border-t-[3px] border-ink px-3 active:bg-row-hover"
        onPress={() =>
          navigation.navigate('LeaderboardTab', {
            screen: 'LeaderboardMain',
            params: { time: 'season' },
          })
        }
      >
        <Text className="text-foreground text-[16px] font-black">
          Leaderboard
        </Text>
      </Pressable>
    </View>
  );
}
