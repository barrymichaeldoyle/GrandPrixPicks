import { reasonText } from '@grandprixpicks/shared/follows';
import type { NavigationProp } from '@react-navigation/native';
import { useNavigation } from '@react-navigation/native';
import { useState } from 'react';

import { Avatar } from '../ui/Avatar';
import { FollowButton } from '../ui/FollowButton';
import type { ConvexId } from '../../integrations/convex/api';
import { api } from '../../integrations/convex/api';
import { useQuery } from '../../integrations/convex/query';
import { useIsSignedIn } from '../../lib/useIsSignedIn';
import type { HomeStackParamList } from '../../navigation/types';
import { Pressable, Text, View } from '../../tw';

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
  avatarUrl?: string;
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
            avatarUrl: user.avatarUrl,
            // Leagues are web-only for now, so a shared-league reason would
            // name something the app cannot show.
            reason: user.mutualFollowerCount > 0 ? reasonText(user) : '',
          }))
        : nearYou.map((user) => ({
            _id: user._id as ConvexId<'users'>,
            username: user.username,
            displayName: user.displayName,
            avatarUrl: user.avatarUrl,
            reason: `P${user.rank} · ${user.points.toLocaleString()} pts`,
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

  // Full-bleed and flat, as the sections around it on Home are (the weekend
  // card, the start lights, the finished season): a header row, then one
  // row per player on a hairline. It used to be a rounded card inset from
  // the edges, the only boxed thing in the column.
  return (
    <View className="border-b border-border">
      <Text
        accessibilityRole="header"
        className="text-foreground px-4 pt-4 pb-2 text-base font-semibold"
      >
        Players to follow
      </Text>
      {rows.map((user) => (
        <View
          className="min-h-14 flex-row items-center gap-3 border-t border-border px-4 py-2"
          key={String(user._id)}
        >
          <Pressable
            accessibilityLabel={`${user.displayName}${
              user.reason ? `, ${user.reason}` : ''
            }, view profile`}
            accessibilityRole="link"
            className="min-h-11 flex-1 flex-row items-center gap-3"
            onPress={() =>
              user.username
                ? navigation.navigate('PublicProfile', {
                    username: user.username,
                  })
                : null
            }
          >
            <Avatar
              imageUrl={user.avatarUrl}
              name={user.displayName}
              size="sm"
            />
            <View className="min-w-0 flex-1">
              <Text
                className="text-foreground text-sm font-semibold"
                numberOfLines={1}
              >
                {user.displayName}
              </Text>
              {user.reason ? (
                <Text className="text-muted text-xs" numberOfLines={1}>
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
  );
}
