import { hasProfile } from '@grandprixpicks/shared/displayName';
import { formatWeekendCount } from '@grandprixpicks/shared/counts';
import { leaderboardRowLabel } from '../lib/leaderboardRowLabel';
import { standingDetail } from '../lib/standings';
import { RankMarker } from './ui/RankMarker';
import { Pressable, Text, View } from '../tw';
import { Avatar } from './ui/Avatar';
import { Numeral } from './ui/Numeral';

type Standing = {
  rank: number;
  username: string;
  displayName?: string;
  avatarUrl?: string;
  points: number;
  raceCount?: number;
  isViewer?: boolean;
};

export function StandingRow({
  entry,
  leaderPoints,
  final = false,
  selected = false,
  onPress,
}: {
  entry: Standing;
  leaderPoints?: number;
  final?: boolean;
  selected?: boolean;
  onPress: () => void;
}) {
  const name = entry.displayName ?? entry.username;
  const detail = standingDetail(entry.rank, entry.points, leaderPoints, final);
  const subline = [
    detail,
    !detail && entry.raceCount ? formatWeekendCount(entry.raceCount) : null,
  ]
    .filter(Boolean)
    .join(' · ');
  const canOpen = hasProfile(entry.username);
  const fill = selected
    ? 'bg-broadcast-blue'
    : entry.isViewer
      ? 'bg-accent-muted'
      : entry.rank === 1
        ? 'bg-broadcast-hover'
        : 'bg-broadcast-row';
  return (
    <Pressable
      accessible
      accessibilityRole={canOpen ? 'button' : 'text'}
      accessibilityLabel={leaderboardRowLabel({ ...entry, name, subline })}
      accessibilityState={{ selected }}
      disabled={!canOpen}
      onPress={onPress}
      className={`min-h-14 flex-row items-center gap-2.5 px-3 py-2.5 active:bg-broadcast-hover ${fill}`}
    >
      <RankMarker rank={entry.rank} isViewer={entry.isViewer} />
      <Avatar imageUrl={entry.avatarUrl} name={name} size="sm" />
      <View className="min-w-0 flex-1 gap-0.5">
        <View className="flex-row items-center gap-1.5">
          <Text
            className="text-foreground shrink text-sm font-semibold"
            numberOfLines={2}
          >
            {name}
          </Text>
          {entry.isViewer ? (
            <Text className="text-xs font-bold text-accent">You</Text>
          ) : null}
        </View>
        {subline ? (
          <Text
            className={
              final && entry.rank === 1
                ? 'text-xs font-semibold text-accent'
                : 'text-muted text-xs'
            }
          >
            {subline}
          </Text>
        ) : null}
      </View>
      <View className="items-end">
        <Numeral variant={entry.rank === 1 ? 'large' : 'body'}>
          {entry.points}
        </Numeral>
        <Text className="text-muted text-xs">pts</Text>
      </View>
    </Pressable>
  );
}
