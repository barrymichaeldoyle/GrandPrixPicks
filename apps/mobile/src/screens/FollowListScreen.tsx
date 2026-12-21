import { resolveDisplayName } from '@grandprixpicks/shared/displayName';
import { keepSeenRows } from '@grandprixpicks/shared/follows';
import type { NavigationProp } from '@react-navigation/native';
import { useNavigation } from '@react-navigation/native';
import { useState } from 'react';

import { Avatar } from '../components/ui/Avatar';
import { EmptyState } from '../components/ui/EmptyState';
import { FollowButton } from '../components/ui/FollowButton';
import { LoadingScreen } from '../components/ui/LoadingScreen';
import type { ConvexId } from '../integrations/convex/api';
import { api } from '../integrations/convex/api';
import { useQuery } from '../integrations/convex/query';
import { READABLE_COLUMN } from '../lib/layout';
import type { FollowListKind, ProfileRoutes } from '../navigation/types';
import { FlatList, Pressable, Text, View } from '../tw';

type Props = {
  route: { params: { username: string; kind: FollowListKind } };
};

/**
 * A player's followers, or the players they follow, as web's
 * `/p/:username/followers` and `/following`: each row opens that profile and
 * carries a follow button, so this is also where a player unfollows people
 * (the row stays for the visit: `keepSeenRows`).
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
  // until the screen closes, so a slipped tap can be undone in place.
  const [seen, setSeen] = useState<NonNullable<typeof users>>([]);
  const rows = users ? keepSeenRows(seen, users) : users;
  if (rows && rows.length !== seen.length) {
    setSeen(rows);
  }

  if (profile === null) {
    return (
      <View className="flex-1 bg-page">
        <EmptyState icon="person-outline" title="User not found." />
      </View>
    );
  }
  if (profile === undefined || rows === undefined) {
    return <LoadingScreen />;
  }
  if (rows === null) {
    return (
      <View className="flex-1 bg-page">
        <EmptyState
          icon="lock-closed-outline"
          title="Sign in to see this list."
        />
      </View>
    );
  }

  const ownerName = resolveDisplayName(profile);
  // The live count, not `rows`: a row kept after an unfollow is no longer
  // one of them.
  const count = users?.length ?? 0;
  const countLabel =
    kind === 'followers'
      ? `${count} ${count === 1 ? 'follower' : 'followers'}`
      : `Follows ${count} ${count === 1 ? 'player' : 'players'}`;

  return (
    <FlatList
      className="flex-1 bg-page"
      contentContainerStyle={[READABLE_COLUMN, { flexGrow: 1 }]}
      data={rows}
      keyExtractor={(user) => String(user._id)}
      ListHeaderComponent={
        rows.length > 0 ? (
          <View className="flex-row items-center gap-2 px-4 pt-4 pb-3">
            <Avatar imageUrl={profile.avatarUrl} name={ownerName} size="sm" />
            <Text className="text-foreground text-[15px] font-semibold">
              {ownerName}
            </Text>
            <Text className="text-muted text-sm">· {countLabel}</Text>
          </View>
        ) : undefined
      }
      ListEmptyComponent={
        <EmptyState
          icon="people-outline"
          title={
            kind === 'followers'
              ? 'No followers yet.'
              : 'Not following anyone yet.'
          }
        />
      }
      renderItem={({ item: user, index }) => {
        const name = resolveDisplayName(user);
        const isViewer = me ? user._id === me._id : false;
        return (
          <View
            className={`flex-row items-center gap-3 border-b border-border px-4 py-3 ${
              index === 0 ? 'border-t' : ''
            } ${isViewer ? 'bg-accent/10' : ''}`}
          >
            <Pressable
              accessibilityLabel={`${name}, view profile`}
              accessibilityRole="link"
              className="min-h-12 flex-1 flex-row items-center gap-3"
              disabled={!user.username}
              onPress={() =>
                user.username
                  ? navigation.navigate('PublicProfile', {
                      username: user.username,
                    })
                  : null
              }
            >
              <Avatar imageUrl={user.avatarUrl} name={name} size="lg" />
              <View className="min-w-0 flex-1 gap-0.5">
                <View className="flex-row items-center gap-2">
                  <Text
                    className="text-foreground shrink text-base font-semibold"
                    numberOfLines={1}
                  >
                    {name}
                  </Text>
                  {isViewer ? (
                    <Text className="overflow-hidden rounded-full bg-accent px-1.5 py-px text-xs font-extrabold text-text-on-accent">
                      You
                    </Text>
                  ) : null}
                </View>
                {user.username ? (
                  <Text className="text-muted text-[13px]" numberOfLines={1}>
                    @{user.username}
                  </Text>
                ) : null}
              </View>
            </Pressable>
            {isViewer ? null : (
              <FollowButton
                compact
                followeeId={user._id as ConvexId<'users'>}
                source={`${kind}_list`}
              />
            )}
          </View>
        );
      }}
    />
  );
}
