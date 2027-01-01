import { SESSION_LABELS_FULL } from '@grandprixpicks/shared/sessions';
import type { SessionType } from '@grandprixpicks/shared/sessions';
import type { NavigationProp } from '@react-navigation/native';
import { useNavigation } from '@react-navigation/native';

import type { ConvexId } from '../../integrations/convex/api';
import type { HomeStackParamList } from '../../navigation/types';
import { shortRaceName } from '../../lib/raceNames';
import { Pressable, Text, View } from '../../tw';
import { PlayerHelmet } from '../night/Helmet';
import { FlagImage } from '../ui/FlagImage';
import type { FeedEvent } from './FeedEventCard';
import { formatRelativeTime } from './helpers';
import { feedPanel } from './FeedPanel';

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
    <View className="min-h-[56px] flex-row items-center gap-2.5 px-3 py-2.5">
      {raceSlug ? <FlagImage raceSlug={raceSlug} /> : null}
      <View className="min-w-0 flex-1">
        <Text
          className="text-foreground text-[21px] leading-[25px] font-black"
          numberOfLines={1}
        >
          {shortRaceName(first.raceName ?? 'Race')}
        </Text>
        <Text className="text-[15px] leading-[19px] font-bold text-warning">
          {label} result changed
        </Text>
      </View>
      <Text className="text-muted text-[14px]">
        {formatRelativeTime(first.createdAt)}
      </Text>
    </View>
  );

  return (
    <View className={feedPanel}>
      {raceSlug ? (
        <Pressable
          accessibilityLabel={`${first.raceName}, ${label} result changed`}
          accessibilityRole="button"
          onPress={() => navigation.navigate('RaceDetail', { raceSlug })}
        >
          {titleRow}
        </Pressable>
      ) : (
        titleRow
      )}
      {note ? (
        <Text className="text-foreground px-3 pb-3 text-[16px] leading-[22px]">
          {note}
        </Text>
      ) : null}
      {rows.map((event) => {
        const change = pointsChange(event);
        const isViewer = !!viewerId && event.userId === viewerId;
        const name = event.displayName ?? event.username ?? 'A player';
        const username = event.username;
        return (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${name}, ${change === 0 ? 'no change' : `${change > 0 ? 'up' : 'down'} ${Math.abs(change)} ${Math.abs(change) === 1 ? 'point' : 'points'}`}`}
            className={`min-h-[52px] flex-row items-center gap-2.5 border-t-[3px] border-ink px-3 py-2 ${
              isViewer ? 'bg-accent' : 'bg-row-hover'
            }`}
            disabled={!username}
            key={event._id}
            onPress={() =>
              username
                ? navigation.navigate('PublicProfile', { username })
                : undefined
            }
          >
            <PlayerHelmet
              player={{
                userId: String(event.userId ?? name),
                helmetColor: event.helmetColor,
                carColor: event.carColor,
                accessory: event.accessory,
              }}
              size={34}
            />
            <Text
              className={`min-w-0 flex-1 text-[17px] font-bold ${isViewer ? 'text-ink' : 'text-foreground'}`}
              numberOfLines={1}
            >
              {name}
            </Text>
            <Text
              className={`shrink-0 text-[21px] font-black ${
                isViewer
                  ? 'text-ink'
                  : change > 0
                    ? 'text-success'
                    : change < 0
                      ? 'text-error'
                      : 'text-muted'
              }`}
            >
              {change > 0 ? '+' : change < 0 ? '−' : ''}
              {Math.abs(change)}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
