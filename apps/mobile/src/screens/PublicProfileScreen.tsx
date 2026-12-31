import type { NavigationProp } from '@react-navigation/native';
import { useNavigation } from '@react-navigation/native';
import { useCallback, useMemo } from 'react';

import { NightButton } from '../components/night/NightButton';
import { PlayerSafetyActions } from '../components/PlayerSafetyActions';
import type { PlayedWeekend } from '../components/profile/WeekendRow';
import { WeekendRow } from '../components/profile/WeekendRow';
import { EmptyState } from '../components/ui/EmptyState';
import { FollowButton } from '../components/ui/FollowButton';
import { LoadingScreen } from '../components/ui/LoadingScreen';
import { NightTitle } from '../components/ui/Night';
import { CarStand } from '../components/yourCar/CarStand';
import type { ConvexId } from '../integrations/convex/api';
import { api } from '../integrations/convex/api';
import { useQuery } from '../integrations/convex/query';
import { READABLE_COLUMN } from '../lib/layout';
import { routePushUrl } from '../lib/pushRouting';
import { useIsSignedIn } from '../lib/useIsSignedIn';
import { useSignInSheet } from '../lib/useSignInSheet';
import type {
  FollowListKind,
  HomeStackParamList,
  RootTabParamList,
} from '../navigation/types';
import { colors } from '../theme/tokens';
import { ActivityIndicator, FlatList, Pressable, Text, View } from '../tw';

// Lightweight player view reachable from the Home, Leaderboard and More stacks.
// Only needs the username param, so it is typed independently of any stack.
type Props = {
  route: { params: { username: string } };
};

export function PublicProfileScreen({ route }: Props) {
  return <PublicProfileView titled username={route.params.username} />;
}

/**
 * The profile itself, without the screen around it: pushed onto a stack on a
 * phone, and the detail column beside the leaderboard in two columns.
 */
export function PublicProfileView({
  username,
  titled = false,
}: {
  username: string;
  /** The screen's header already shows the username. */
  titled?: boolean;
}) {
  const profile = useQuery(api.users.getProfileByUsername, { username });
  const me = useQuery(api.users.me);
  const navigation = useNavigation<NavigationProp<HomeStackParamList>>();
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

  const history = useQuery(
    api.predictions.getUserPredictionHistory,
    profile && !profile.blockedByViewer
      ? { userId: profile._id as ConvexId<'users'> }
      : 'skip',
  );
  const weekends = useMemo(
    () => history?.filter((weekend) => weekend.hasScores) ?? [],
    [history],
  );
  const openRace = useCallback(
    (raceSlug: string) => {
      // The leaderboard's stack has no race page, so from there it opens Home's.
      if (navigation.getState()?.routeNames.includes('RaceDetail')) {
        navigation.navigate('RaceDetail', { raceSlug });
      } else {
        routePushUrl(`/races/${raceSlug}`);
      }
    },
    [navigation],
  );
  const renderWeekend = useCallback(
    ({ item }: { item: PlayedWeekend }) => (
      <WeekendRow onPress={openRace} weekend={item} />
    ),
    [openRace],
  );

  if (profile === undefined) {
    return <LoadingScreen />;
  }
  if (profile === null) {
    return <EmptyState icon="person-outline" title="Player not found" />;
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

  const safety = isOwner ? null : (
    <PlayerSafetyActions
      userId={profile._id as ConvexId<'users'>}
      username={profile.username ?? undefined}
      blocked={blocked}
    />
  );

  return (
    <FlatList
      className="flex-1"
      contentContainerStyle={[
        READABLE_COLUMN,
        { paddingBottom: 40, paddingHorizontal: 16, paddingTop: 12 },
      ]}
      data={weekends}
      ItemSeparatorComponent={RowGap}
      keyExtractor={(weekend) => weekend.raceId}
      ListFooterComponent={
        blocked ? undefined : <View className="pt-8">{safety}</View>
      }
      ListHeaderComponent={
        <View className="gap-5">
          <View className="flex-row items-start gap-3">
            <View className="min-w-0 flex-1">
              <NightTitle numberOfLines={2} size={36}>
                {displayName}
              </NightTitle>
              {profile.username && !titled ? (
                <Text className="text-muted text-[16px] font-bold">
                  @{profile.username}
                </Text>
              ) : null}
            </View>
            {/* As web's gear beside your own name: where the name and
                username shown here are changed. Settings lives in More. */}
            {isOwner ? (
              <NightButton
                accessibilityLabel="Settings"
                icon="settings-sharp"
                onPress={() =>
                  tabs.navigate('MoreTab', {
                    initial: false,
                    screen: 'Settings',
                  })
                }
                size="sm"
                tone="dark"
              />
            ) : blocked ? null : (
              <FollowButton
                followeeId={profile._id as ConvexId<'users'>}
                source="public_profile"
              />
            )}
          </View>

          <View className="items-center gap-3">
            <View style={{ maxWidth: 380, width: '92%' }}>
              <CarStand
                player={{
                  userId: profile._id,
                  helmetColor: profile.helmetColor,
                  carColor: profile.carColor,
                }}
              />
            </View>
            {isOwner ? (
              <NightButton
                label="Change your car"
                onPress={() => navigation.navigate('YourCar')}
                size="sm"
                tone="cream"
              />
            ) : null}
          </View>

          {/* A blocked player's profile stops at the car. */}
          {blocked ? (
            safety
          ) : (
            <>
              {stats ? (
                <View className="flex-row flex-wrap gap-y-4">
                  <BigNumber
                    label={
                      stats.seasonRank === null
                        ? 'Top 5'
                        : `Top 5, of ${stats.totalPlayers}`
                    }
                    rank
                    value={stats.seasonRank}
                  />
                  <BigNumber
                    label={
                      stats.h2hSeasonRank === null
                        ? 'Duels'
                        : `Duels, of ${stats.h2hTotalPlayers}`
                    }
                    rank
                    value={stats.h2hSeasonRank}
                  />
                  <BigNumber label="Top 5 points" value={stats.totalPoints} />
                  <BigNumber label="Weekends" value={stats.weekendCount} />
                </View>
              ) : null}

              <View className="flex-row gap-2">
                <FollowCount
                  count={followCounts?.followerCount}
                  label="Followers"
                  onPress={() => openList('followers')}
                />
                <FollowCount
                  count={followCounts?.followingCount}
                  label="Following"
                  onPress={() => openList('following')}
                />
              </View>

              {weekends.length > 0 ? (
                <View className="pt-1 pb-2.5">
                  <NightTitle compact>Weekends</NightTitle>
                </View>
              ) : history === undefined ? (
                <ActivityIndicator color={colors.textMuted} />
              ) : (
                <Text className="text-muted text-center text-[16px] font-bold">
                  No scores yet.
                </Text>
              )}
            </>
          )}
        </View>
      }
      renderItem={renderWeekend}
      showsVerticalScrollIndicator={false}
    />
  );
}

function RowGap() {
  return <View className="h-2" />;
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
      className="min-h-[48px] flex-1 flex-row flex-wrap content-center items-center justify-center gap-x-1.5 rounded-lg border-4 border-ink bg-panel px-2 py-1 active:bg-row-hover"
      onPress={onPress}
    >
      <Text className="text-foreground text-[19px] font-black">
        {count ?? ''}
      </Text>
      <Text className="text-foreground text-[15px] font-bold">
        {label === 'Followers' && count === 1 ? 'Follower' : label}
      </Text>
    </Pressable>
  );
}

function BigNumber({
  value,
  label,
  rank = false,
}: {
  value: number | null;
  label: string;
  /** A place on the board, "P3". A player without one yet has a dash. */
  rank?: boolean;
}) {
  return (
    <View
      accessibilityLabel={`${label}: ${value === null ? 'unranked' : rank ? `P${value}` : value}`}
      accessible
      className="w-1/2"
    >
      <Text
        className="text-foreground text-[42px] leading-[46px] font-black"
        maxFontSizeMultiplier={1.2}
      >
        {value === null ? '–' : rank ? `P${value}` : value.toLocaleString()}
      </Text>
      <Text className="text-muted text-[15px] leading-[19px] font-bold">
        {label}
      </Text>
    </View>
  );
}
