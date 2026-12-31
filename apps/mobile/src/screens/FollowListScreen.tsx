import { resolveDisplayName } from '@grandprixpicks/shared/displayName';
import {
  keepSeenRows,
  seasonStandingText,
} from '@grandprixpicks/shared/follows';
import type { NavigationProp } from '@react-navigation/native';
import { useNavigation } from '@react-navigation/native';
import { useState } from 'react';

import { nightRow, nightRowNext } from '../components/night/classes';
import { PlayerHelmet } from '../components/night/Helmet';
import { EmptyState } from '../components/ui/EmptyState';
import { FollowButton } from '../components/ui/FollowButton';
import { LoadingScreen } from '../components/ui/LoadingScreen';
import { NightTitle } from '../components/ui/Night';
import { PrimaryButton } from '../components/ui/PrimaryButton';
import { SegmentedTabs } from '../components/ui/SegmentedTabs';
import type { ConvexId } from '../integrations/convex/api';
import { api } from '../integrations/convex/api';
import { useQuery } from '../integrations/convex/query';
import { READABLE_COLUMN } from '../lib/layout';
import type {
  FollowListKind,
  ProfileRoutes,
  RootTabParamList,
} from '../navigation/types';
import { FlatList, Pressable, Text, View } from '../tw';

type Props = {
  route: { params: { username: string; kind: FollowListKind } };
};

type FollowRow = {
  _id: string;
  username?: string;
  displayName?: string;
  helmetColor?: string;
  carColor?: string;
  seasonRank?: number;
  seasonPoints?: number;
  followsViewer?: boolean;
};

/**
 * A player's followers, or the players they follow, as web's
 * `/p/:username/followers` and `/following` (`-follow-list-page.tsx`): the
 * player on top, a switch between the two lists, then one row per person
 * with their place on the season board and whether they follow you back.
 * Each row opens that profile and carries a follow button, so this is also
 * where a player unfollows people (the row stays for the visit:
 * `keepSeenRows`).
 *
 * Reached from the counts on `PublicProfileView`, which sends a guest to
 * sign-in instead: both list queries return null without a viewer.
 */
export function FollowListScreen({ route }: Props) {
  const { username, kind } = route.params;
  const navigation = useNavigation<NavigationProp<ProfileRoutes>>();
  const profile = useQuery(api.users.getProfileByUsername, { username });
  const me = useQuery(api.users.me);
  const userId = profile ? (profile._id as ConvexId<'users'>) : null;
  const counts = useQuery(
    api.follows.getFollowCounts,
    userId ? { userId } : 'skip',
  );
  const followers = useQuery(
    api.follows.listFollowers,
    userId && kind === 'followers' ? { userId } : 'skip',
  );
  const following = useQuery(
    api.follows.listFollowing,
    userId && kind === 'following' ? { userId } : 'skip',
  );
  const users = kind === 'followers' ? followers : following;
  // Someone unfollowed from this list keeps their row (now reading Follow)
  // until the screen closes, so a slipped tap can be undone in place. The
  // switch to the other list starts that list's own memory.
  const [seen, setSeen] = useState<{
    kind: FollowListKind;
    rows: FollowRow[];
  }>({ kind, rows: [] });
  const seenRows = seen.kind === kind ? seen.rows : [];
  const rows = users ? keepSeenRows<FollowRow>(seenRows, users) : users;
  if (rows && (seen.kind !== kind || rows.length !== seen.rows.length)) {
    setSeen({ kind, rows });
  }

  if (profile === null) {
    return <EmptyState icon="person-outline" title="Player not found" />;
  }
  if (profile === undefined || rows === undefined) {
    return <LoadingScreen />;
  }
  if (rows === null) {
    return (
      <EmptyState
        icon="lock-closed-outline"
        title="Sign in to see this list."
      />
    );
  }

  const ownerName = resolveDisplayName(profile);

  return (
    <FlatList
      className="flex-1"
      contentContainerStyle={[
        READABLE_COLUMN,
        { flexGrow: 1, paddingBottom: 24, paddingHorizontal: 16 },
      ]}
      data={rows}
      keyExtractor={(user) => String(user._id)}
      ListHeaderComponent={
        <View className="gap-4 pt-4 pb-4">
          <View className="flex-row items-center gap-3.5">
            <PlayerHelmet
              player={{ ...profile, userId: profile._id }}
              size={72}
            />
            <View className="min-w-0 flex-1">
              <NightTitle numberOfLines={2} size={30}>
                {ownerName}
              </NightTitle>
              {profile.username ? (
                <Text
                  className="text-muted text-[16px] font-bold"
                  numberOfLines={1}
                >
                  @{profile.username}
                </Text>
              ) : null}
            </View>
          </View>
          <SegmentedTabs
            value={kind}
            options={[
              {
                value: 'followers',
                label: countLabel('Followers', counts?.followerCount),
              },
              {
                value: 'following',
                label: countLabel('Following', counts?.followingCount),
              },
            ]}
            onChange={(next) => navigation.setParams({ kind: next })}
          />
        </View>
      }
      ListEmptyComponent={
        <FollowListEmpty kind={kind} isOwner={profile.isOwner} />
      }
      renderItem={({ item: user }) => (
        <FollowListRow
          user={user}
          isViewer={me ? user._id === me._id : false}
          source={`${kind}_list`}
          onOpen={() =>
            user.username
              ? navigation.navigate('PublicProfile', {
                  username: user.username,
                })
              : null
          }
        />
      )}
    />
  );
}

function countLabel(label: string, count: number | undefined): string {
  return count === undefined ? label : `${label} ${count}`;
}

function FollowListEmpty({
  kind,
  isOwner,
}: {
  kind: FollowListKind;
  isOwner: boolean;
}) {
  const navigation = useNavigation<NavigationProp<RootTabParamList>>();
  if (kind === 'followers') {
    return <EmptyState icon="people-outline" title="No followers yet." />;
  }
  return (
    <EmptyState
      icon="person-add-outline"
      title="Not following anyone yet."
      action={
        isOwner ? (
          <View className="mt-2">
            <PrimaryButton
              label="Find players on the leaderboard"
              onPress={() =>
                navigation.navigate('LeaderboardTab', {
                  screen: 'LeaderboardMain',
                  params: { time: 'season' },
                })
              }
            />
          </View>
        ) : undefined
      }
    />
  );
}

function FollowListRow({
  user,
  isViewer,
  source,
  onOpen,
}: {
  user: FollowRow;
  isViewer: boolean;
  source: string;
  onOpen: () => void;
}) {
  const name = resolveDisplayName(user);
  const standing = seasonStandingText(user);
  const label = [
    name,
    isViewer ? 'you' : null,
    user.followsViewer ? 'follows you' : null,
    standing,
  ]
    .filter(Boolean)
    .join(', ');

  const ink = isViewer ? 'text-ink' : 'text-foreground';
  const quiet = isViewer ? 'text-ink' : 'text-muted';

  return (
    <View
      className={isViewer ? nightRowNext : nightRow}
      style={{ marginBottom: 8, paddingVertical: 4 }}
    >
      <Pressable
        accessibilityLabel={`${label}, view profile`}
        accessibilityRole="link"
        className="min-h-[52px] min-w-0 flex-1 flex-row items-center gap-2.5"
        disabled={!user.username}
        onPress={onOpen}
      >
        <PlayerHelmet player={{ ...user, userId: user._id }} size={42} />
        <View className="min-w-0 flex-1">
          <Text
            className={`text-[17px] leading-[21px] font-black ${ink}`}
            numberOfLines={1}
          >
            {name}
          </Text>
          {user.followsViewer ? (
            <Text className={`text-[14px] leading-[18px] font-bold ${quiet}`}>
              Follows you
            </Text>
          ) : null}
        </View>
        {user.seasonRank !== undefined && user.seasonPoints !== undefined ? (
          <View className="items-end">
            <Text
              className={`text-[21px] leading-[24px] font-black ${ink}`}
              maxFontSizeMultiplier={1.2}
            >
              P{user.seasonRank}
            </Text>
            <Text
              className={`text-[13px] leading-[16px] font-bold ${quiet}`}
              maxFontSizeMultiplier={1.2}
            >
              {user.seasonPoints} pts
            </Text>
          </View>
        ) : null}
      </Pressable>
      {isViewer ? null : (
        <FollowButton
          compact
          followeeId={user._id as ConvexId<'users'>}
          source={source}
        />
      )}
    </View>
  );
}
