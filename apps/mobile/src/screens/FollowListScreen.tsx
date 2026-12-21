import { resolveDisplayName } from '@grandprixpicks/shared/displayName';
import { keepSeenRows } from '@grandprixpicks/shared/follows';
import type { NavigationProp } from '@react-navigation/native';
import { useNavigation } from '@react-navigation/native';
import { useState } from 'react';

import { Avatar } from '../components/ui/Avatar';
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
      <View className="flex-1 bg-page px-4">
        <Text className="p-4 text-sm text-error">User not found.</Text>
      </View>
    );
  }
  if (profile === undefined || rows === undefined) {
    return <LoadingScreen />;
  }
  if (rows === null) {
    return (
      <View className="flex-1 bg-page px-4">
        <Text className="text-muted p-4 text-center text-sm">
          You must be signed in to view this list.
        </Text>
      </View>
    );
  }

  return (
    <FlatList
      className="flex-1 bg-page"
      contentContainerStyle={READABLE_COLUMN}
      data={rows}
      keyExtractor={(user) => String(user._id)}
      ListEmptyComponent={
        <Text className="text-muted p-6 text-center text-sm">
          {kind === 'followers'
            ? 'No followers yet.'
            : 'Not following anyone yet.'}
        </Text>
      }
      renderItem={({ item: user }) => {
        const name = resolveDisplayName(user);
        const isViewer = me ? user._id === me._id : false;
        return (
          <View className="min-h-14 flex-row items-center gap-3 border-b border-border px-4 py-2">
            <Pressable
              accessibilityLabel={`${name}, view profile`}
              accessibilityRole="link"
              className="min-h-11 flex-1 flex-row items-center gap-3"
              disabled={!user.username}
              onPress={() =>
                user.username
                  ? navigation.navigate('PublicProfile', {
                      username: user.username,
                    })
                  : null
              }
            >
              <Avatar imageUrl={user.avatarUrl} name={name} size="md" />
              <View className="min-w-0 flex-1">
                <Text
                  className="text-foreground text-[15px] font-semibold"
                  numberOfLines={1}
                >
                  {name}
                </Text>
                {user.username ? (
                  <Text className="text-muted text-xs" numberOfLines={1}>
                    @{user.username}
                  </Text>
                ) : null}
              </View>
            </Pressable>
            {isViewer ? (
              <Text className="text-muted text-sm font-medium">You</Text>
            ) : (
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
