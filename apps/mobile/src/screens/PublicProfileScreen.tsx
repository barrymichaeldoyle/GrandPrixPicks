import type { NavigationProp } from '@react-navigation/native';
import { useNavigation } from '@react-navigation/native';

import { useQuery } from '../integrations/convex/query';

import { BroadcastField } from '../components/ui/Broadcast';
import { Avatar } from '../components/ui/Avatar';
import { FollowButton } from '../components/ui/FollowButton';
import { LoadingScreen } from '../components/ui/LoadingScreen';
import { Numeral } from '../components/ui/Numeral';
import { PlayerSafetyActions } from '../components/PlayerSafetyActions';
import type { ConvexId } from '../integrations/convex/api';
import { api } from '../integrations/convex/api';
import { READABLE_COLUMN } from '../lib/layout';
import { useIsSignedIn } from '../lib/useIsSignedIn';
import { useSignInSheet } from '../lib/useSignInSheet';
import type {
  FollowListKind,
  ProfileRoutes,
  RootTabParamList,
} from '../navigation/types';
import { colors } from '../theme/tokens';
import { Ionicons } from '../components/ui/Ionicons';
import { Pressable, ScrollView, Text, View } from '../tw';

// Lightweight player view reachable from the Home, Leaderboard and More stacks.
// Only needs the username param, so it is typed independently of any stack.
type Props = {
  route: { params: { username: string } };
};

export function PublicProfileScreen({ route }: Props) {
  return <PublicProfileView username={route.params.username} />;
}

/**
 * The profile itself, without the screen around it: pushed onto a stack on a
 * phone, and the detail column beside the leaderboard in two columns.
 */
export function PublicProfileView({ username }: { username: string }) {
  const profile = useQuery(api.users.getProfileByUsername, { username });
  const me = useQuery(api.users.me);
  const navigation = useNavigation<NavigationProp<ProfileRoutes>>();
  const tabs = useNavigation<NavigationProp<RootTabParamList>>();
  const isSignedIn = useIsSignedIn();
  const openSignIn = useSignInSheet();
  const followCounts = useQuery(
    api.follows.getFollowCounts,
    profile && !profile.blockedByViewer
      ? { userId: profile._id as ConvexId<'users'> }
      : 'skip',
  );
  const stats = useQuery(
    api.users.getUserStats,
    profile && !profile.blockedByViewer
      ? { userId: profile._id as ConvexId<'users'> }
      : 'skip',
  );

  if (profile === undefined) {
    return <LoadingScreen />;
  }
  if (profile === null) {
    return (
      <View className="flex-1 bg-page px-4">
        <Text className="p-4 text-sm text-error">User not found.</Text>
      </View>
    );
  }

  const isOwner = me ? profile._id === me._id : false;
  const displayName = profile.displayName ?? profile.username ?? username;
  const blocked = profile.blockedByViewer;
  const profileUsername = profile.username;

  // Both lists need a viewer (`follows.listFollowers` returns null without
  // one), so a guest's tap asks them to sign in, as web's list pages do.
  function openList(kind: FollowListKind) {
    if (!isSignedIn) {
      openSignIn();
      return;
    }
    if (profileUsername) {
      navigation.navigate('FollowList', { username: profileUsername, kind });
    }
  }

  return (
    <ScrollView
      className="flex-1 bg-page"
      contentContainerClassName="gap-[22px] px-4 pb-10 pt-4"
      contentContainerStyle={READABLE_COLUMN}
    >
      <View>
        <View className="flex-row items-center gap-4 p-4">
          <BroadcastField />
          <Avatar
            imageUrl={profile.avatarUrl ?? undefined}
            name={displayName}
            size="lg"
          />
          <View className="flex-1 gap-1">
            <View className="flex-row items-center gap-1">
              <Text
                className="shrink text-[22px] font-black text-white italic"
                numberOfLines={2}
              >
                {displayName}
              </Text>
              {/* As web's gear beside your own name: where the name and
                username shown here are changed. Settings lives in More. */}
              {isOwner ? (
                <Pressable
                  accessibilityLabel="Settings"
                  accessibilityRole="button"
                  className="p-1.5"
                  hitSlop={6}
                  onPress={() =>
                    tabs.navigate('MoreTab', {
                      initial: false,
                      screen: 'Settings',
                    })
                  }
                >
                  <Ionicons
                    color={colors.broadcastMuted}
                    name="settings-outline"
                    size={18}
                  />
                </Pressable>
              ) : null}
            </View>
            {profile.username ? (
              <Text className="text-sm text-broadcast-muted">
                @{profile.username}
              </Text>
            ) : null}
          </View>
        </View>

        {/* A blocked player's profile stops at the header. */}
        {blocked ? null : (
          <View className="flex-row items-center justify-around bg-broadcast-row py-2">
            <FollowCount
              count={followCounts?.followerCount}
              label="Followers"
              onPress={() => openList('followers')}
            />
            <View className="h-7 w-px bg-border" />
            <FollowCount
              count={followCounts?.followingCount}
              label="Following"
              onPress={() => openList('following')}
            />
          </View>
        )}

        {!isOwner && !blocked ? (
          <View className="items-center bg-broadcast-row pb-3">
            <FollowButton
              followeeId={profile._id as ConvexId<'users'>}
              source="public_profile"
            />
          </View>
        ) : null}
      </View>
      {stats && !blocked ? (
        <View className="gap-[3px]">
          <Text
            accessibilityRole="header"
            className="text-foreground pb-2 text-lg font-bold"
          >
            Season standings
          </Text>
          <View className="flex-row items-center gap-3 bg-broadcast-hover px-4 py-4">
            <View className="flex-1 gap-1">
              <Text className="text-sm font-bold text-white">Top 5 points</Text>
              <Text className="text-xs text-broadcast-muted">
                {stats.scoredWeekends}{' '}
                {stats.scoredWeekends === 1 ? 'weekend' : 'weekends'} scored
              </Text>
            </View>
            <Numeral variant="large" tone="accent">
              {stats.totalPoints.toLocaleString()}
            </Numeral>
          </View>
          <RankRow
            label="Top 5 rank"
            rank={stats.seasonRank}
            field={stats.totalPlayers}
          />
          <RankRow
            label="Team-mate rank"
            rank={stats.h2hSeasonRank}
            field={stats.h2hTotalPlayers}
          />
          <Text className="text-muted pt-3 text-sm">
            {stats.weekendCount}{' '}
            {stats.weekendCount === 1 ? 'weekend' : 'weekends'} played across
            all seasons
          </Text>
        </View>
      ) : null}
      {!isOwner ? (
        <PlayerSafetyActions
          userId={profile._id as ConvexId<'users'>}
          username={profile.username ?? undefined}
          blocked={blocked}
        />
      ) : null}
    </ScrollView>
  );
}

function FollowCount({
  count,
  label,
  onPress,
}: {
  count: number | undefined;
  label: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityLabel={
        label === 'Followers' && count === 1
          ? '1 follower'
          : `${count ?? 0} ${label.toLowerCase()}`
      }
      accessibilityRole="button"
      className="flex-1 items-center py-1"
      onPress={onPress}
    >
      <Numeral variant="large">{count ?? '—'}</Numeral>
      <Text className="text-muted mt-0.5 text-xs font-medium">{label}</Text>
    </Pressable>
  );
}

function RankRow({
  label,
  rank,
  field,
}: {
  label: string;
  rank: number | null;
  field: number;
}) {
  return (
    <View
      accessible
      className="flex-row flex-wrap items-center justify-between gap-2 bg-broadcast-row px-4 py-3"
    >
      <Text className="text-sm font-medium text-white">{label}</Text>
      {rank != null ? (
        <View className="flex-row items-baseline gap-1.5">
          <Numeral variant="body">{`P${rank.toLocaleString()}`}</Numeral>
          <Text className="text-sm text-broadcast-muted">
            of {field.toLocaleString()}
          </Text>
        </View>
      ) : (
        <Text className="text-muted text-sm">Unranked</Text>
      )}
    </View>
  );
}
