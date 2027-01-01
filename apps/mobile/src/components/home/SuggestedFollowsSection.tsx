import type { PaintId } from '@grandprixpicks/shared/playerPaint';
import { reasonText } from '@grandprixpicks/shared/follows';
import type { NavigationProp } from '@react-navigation/native';
import { useNavigation } from '@react-navigation/native';
import { useState } from 'react';

import { PlayerHelmet } from '../night/Helmet';
import { FollowButton } from '../ui/FollowButton';
import type { ConvexId } from '../../integrations/convex/api';
import { api } from '../../integrations/convex/api';
import { useQuery } from '../../integrations/convex/query';
import { useIsSignedIn } from '../../lib/useIsSignedIn';
import type { HomeStackParamList } from '../../navigation/types';
import { Pressable, Text, View } from '../../tw';
import {
  nightPanel,
  nightPanelRow,
  nightPanelRowDivider,
} from '../night/classes';
import { NightTitle } from '../ui/Night';

/**
 * Who to follow, ranked by mutual followers and shared leagues — matching
 * web's `SuggestedFollowsCard`, not mobile's old `TopPlayersToFollow` (season
 * leaderboard rank, shown only over an empty feed). Web keeps this visible
 * on every load, in the rail beside the dashboard; mobile has no rail, so it
 * sits directly under the picks card instead, same as web's placement logic
 * (context for the picks a player just made or is about to).
 */
type Row = {
  _id: ConvexId<'users'>;
  username: string;
  displayName: string;
  helmetColor?: PaintId;
  carColor?: PaintId;
  accessory?: string | null;
  /** The "why" line; empty when there is nothing worth saying. */
  reason: string;
};

export function SuggestedFollowsSection() {
  const navigation = useNavigation<NavigationProp<HomeStackParamList>>();
  const isSignedIn = useIsSignedIn();
  const suggested = useQuery(
    api.follows.getSuggestedLeagueMembersToFollow,
    isSignedIn ? { limit: 3 } : 'skip',
  );
  // For the player in no league, who used to get no section at all: the
  // rows either side of them on the season board. Same fallback as web.
  const nearYou = useQuery(
    api.follows.getPlayersNearYou,
    isSignedIn ? { limit: 3 } : 'skip',
  );

  const liveRows: Row[] | undefined =
    suggested === undefined || nearYou === undefined
      ? undefined
      : suggested.length > 0
        ? suggested.map((user) => ({
            _id: user._id as ConvexId<'users'>,
            username: user.username,
            displayName: user.displayName,
            helmetColor: user.helmetColor,
            carColor: user.carColor,
            accessory: user.accessory,
            // Leagues are web-only for now, so a shared-league reason would
            // name something the app cannot show.
            reason: user.mutualFollowerCount > 0 ? reasonText(user) : '',
          }))
        : nearYou.map((user) => ({
            _id: user._id as ConvexId<'users'>,
            username: user.username,
            displayName: user.displayName,
            helmetColor: user.helmetColor,
            carColor: user.carColor,
            accessory: user.accessory,
            reason: `P${user.rank} · ${user.points} pts`,
          }));

  /*
   * Following someone drops them from this reactive query's result and pulls
   * a replacement in behind them — refilling the list is what causes follow
   * fatigue, so the mount pins whoever it showed first. Matches web.
   */
  const [pinned, setPinned] = useState<Row[] | undefined>(undefined);
  if (pinned === undefined && liveRows && liveRows.length > 0) {
    // Guarded render-time state adjustment, not an effect: avoids painting
    // a blank section for one frame while never accepting a reactive swap.
    // oxlint-disable-next-line react/set-state-in-effect
    setPinned(liveRows);
  }
  const rows = pinned ?? liveRows;

  if (!rows || rows.length === 0) {
    return null;
  }

  return (
    <View className="gap-2 px-4 pb-6">
      <NightTitle compact>Players to follow</NightTitle>
      <View className={nightPanel}>
        {rows.map((user, index) => (
          <View
            className={`${nightPanelRow} ${index > 0 ? nightPanelRowDivider : ''}`}
            key={String(user._id)}
          >
            <Pressable
              accessibilityLabel={`${user.displayName}${
                user.reason ? `, ${user.reason}` : ''
              }, view profile`}
              accessibilityRole="link"
              className="min-h-[44px] flex-1 flex-row items-center gap-3"
              onPress={() =>
                user.username
                  ? navigation.navigate('PublicProfile', {
                      username: user.username,
                    })
                  : null
              }
            >
              <PlayerHelmet player={{ ...user, userId: user._id }} size={40} />
              <View className="min-w-0 flex-1">
                <Text
                  className="text-foreground text-[17px] leading-[21px] font-bold"
                  numberOfLines={1}
                >
                  {user.displayName}
                </Text>
                {user.reason ? (
                  <Text
                    className="text-muted text-[14px] leading-[18px]"
                    numberOfLines={1}
                  >
                    {user.reason}
                  </Text>
                ) : null}
              </View>
            </Pressable>
            <FollowButton
              compact
              followeeId={user._id}
              source="suggested_follows"
            />
          </View>
        ))}
      </View>
    </View>
  );
}
