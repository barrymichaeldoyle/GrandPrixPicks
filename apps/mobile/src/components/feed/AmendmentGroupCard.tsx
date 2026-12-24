import { SESSION_LABELS_FULL } from '@grandprixpicks/shared/sessions';
import type { SessionType } from '@grandprixpicks/shared/sessions';
import type { NavigationProp } from '@react-navigation/native';
import { useNavigation } from '@react-navigation/native';

import type { ConvexId } from '../../integrations/convex/api';
import type { HomeStackParamList } from '../../navigation/types';
import { useTypography } from '../../theme/typography';
import { Pressable, Text, View } from '../../tw';
import { Avatar } from '../ui/Avatar';
import type { FeedEvent } from './FeedEventCard';
import { formatRelativeTime } from './helpers';
import { FlagStrip } from './SessionGroupCard';

function pointsChange(event: FeedEvent): number {
  return (event.points ?? 0) - (event.previousPoints ?? event.points ?? 0);
}

/**
 * One official amendment to a session, for everyone in the feed it moved, as
 * web's `AmendmentGroup`. The change is said once, then each player's row
 * says what it did to them. The session board that follows lists every
 * player's current points.
 */
export function AmendmentGroupCard({
  events,
  viewerId,
}: {
  events: FeedEvent[];
  viewerId?: ConvexId<'users'>;
}) {
  const navigation = useNavigation<NavigationProp<HomeStackParamList>>();
  const { titleFontFamily } = useTypography();
  const first = events[0];
  if (!first) {
    return null;
  }
  const label =
    SESSION_LABELS_FULL[first.sessionType as SessionType] ??
    first.sessionType ??
    'Session';
  const note = events.find((event) => event.amendmentNote)?.amendmentNote;

  // You first, then the biggest gains down to the biggest losses.
  const rows = [...events].sort((a, b) => {
    const aViewer = !!viewerId && a.userId === viewerId;
    const bViewer = !!viewerId && b.userId === viewerId;
    if (aViewer !== bViewer) {
      return aViewer ? -1 : 1;
    }
    return pointsChange(b) - pointsChange(a);
  });

  const raceSlug = first.raceSlug;
  const titleRow = (
    <View className="flex-row items-stretch border-b border-broadcast-edge bg-broadcast-hover">
      {raceSlug ? <FlagStrip raceSlug={raceSlug} /> : null}
      <View className="flex-1 flex-row items-center justify-between gap-2 px-2 py-1">
        <View className="min-w-0 flex-1">
          <Text
            className="text-foreground text-sm leading-tight font-semibold"
            numberOfLines={1}
            style={
              titleFontFamily ? { fontFamily: titleFontFamily } : undefined
            }
          >
            {first.raceName}
          </Text>
          <Text className="text-xs font-medium text-warning">
            {label} result amended
          </Text>
        </View>
        <Text className="text-muted shrink-0 text-xs">
          {formatRelativeTime(first.createdAt)}
        </Text>
      </View>
    </View>
  );

  return (
    <View>
      <View className="overflow-hidden border-y border-broadcast-base bg-broadcast-row">
        {raceSlug ? (
          <Pressable
            accessibilityLabel={`${first.raceName}, ${label} result amended`}
            accessibilityRole="button"
            onPress={() => navigation.navigate('RaceDetail', { raceSlug })}
          >
            {titleRow}
          </Pressable>
        ) : (
          titleRow
        )}
        {note ? (
          <Text className="text-foreground bg-broadcast-hover px-2.5 py-2.5 text-sm">
            {note}
          </Text>
        ) : null}
      </View>
      {rows.map((event) => {
        const change = pointsChange(event);
        const isViewer = !!viewerId && event.userId === viewerId;
        const name = event.displayName ?? event.username ?? 'Unknown';
        const username = event.username;
        return (
          <Pressable
            accessibilityRole="button"
            className={`flex-row items-center gap-2 border-b border-broadcast-edge px-2.5 py-2 ${
              isViewer ? 'bg-accent/10' : 'bg-broadcast-row'
            }`}
            disabled={!username}
            key={event._id}
            onPress={() =>
              username
                ? navigation.navigate('PublicProfile', { username })
                : undefined
            }
          >
            <Avatar imageUrl={event.avatarUrl} name={name} size="sm" />
            <Text
              className="text-foreground min-w-0 flex-1 text-sm font-semibold"
              numberOfLines={1}
            >
              {name}
            </Text>
            <Text
              className={`shrink-0 text-sm font-semibold ${
                change > 0
                  ? 'text-success'
                  : change < 0
                    ? 'text-error'
                    : 'text-muted'
              }`}
            >
              {change > 0 ? '+' : change < 0 ? '−' : ''}
              {Math.abs(change)} {Math.abs(change) === 1 ? 'pt' : 'pts'}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
