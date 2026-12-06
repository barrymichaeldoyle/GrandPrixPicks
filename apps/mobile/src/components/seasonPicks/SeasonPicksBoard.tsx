import { ANONYMOUS_NAME } from '@grandprixpicks/shared/displayName';
import { seasonPicksBoardStatus } from '@grandprixpicks/shared/seasonPicksSurfaces';
import type { FunctionReturnType } from 'convex/server';
import type { ReactElement } from 'react';
// Manual memo on purpose: mobile has no React Compiler.
// oxlint-disable-next-line no-restricted-imports
import { memo, useCallback, useMemo } from 'react';
import { RefreshControl } from 'react-native';

import type { ConvexId } from '../../integrations/convex/api';
import { api } from '../../integrations/convex/api';
import { useQuery } from '../../integrations/convex/query';
import { READABLE_COLUMN } from '../../lib/layout';
import { seasonPicksRowLabel } from '../../lib/seasonPicks';
import { colors } from '../../theme/tokens';
import { FlatList, Pressable, Text, View } from '../../tw';
import { Avatar } from '../ui/Avatar';
import { CHROME_END_PADDING } from '../ui/TabChrome';
import { EmptyState } from '../ui/EmptyState';
import { LoadingScreen } from '../ui/LoadingScreen';
import { Numeral } from '../ui/Numeral';

type Board = NonNullable<
  FunctionReturnType<typeof api.seasonPicks.getSeasonPicksBoard>
>;
type BoardEntry = Board['entries'][number];

/**
 * The season picks board, as the Leaderboard screen's "Season picks" view:
 * web's `SeasonPicksContent`. Its own board, never part of the season
 * standings beside it (`docs/season-picks.md`). The screen offers the view
 * only once season picks are announced and locked
 * (`seasonPicksBoardVisible`), so this never asks before then.
 */
export function SeasonPicksBoard({
  header,
  viewerId,
  selectedUsername,
  onPressRow,
  scrollProps,
  twoColumns,
  refreshing,
  onRefresh,
}: {
  /** The screen's filters, above the board. */
  header: ReactElement;
  viewerId: ConvexId<'users'> | undefined;
  selectedUsername: string | null;
  onPressRow: (username: string) => void;
  /** Hide-on-scroll handlers, in one column. */
  scrollProps?: object;
  twoColumns: boolean;
  refreshing: boolean;
  onRefresh: () => void;
}) {
  const board = useQuery(api.seasonPicks.getSeasonPicksBoard, {});
  const grid = useQuery(
    api.seasonPicks.getSeasonPicksGrid,
    board ? { season: board.season, scope: 'season_picks' } : 'skip',
  );
  const codeById = useMemo(
    () => new Map((grid?.drivers ?? []).map((d) => [d._id, d.code])),
    [grid],
  );
  const renderItem = useCallback(
    ({ item }: { item: BoardEntry }) => (
      <SeasonPicksRow
        codeById={codeById}
        entry={item}
        isViewer={item.userId === viewerId}
        onPressRow={onPressRow}
        selected={item.username !== null && item.username === selectedUsername}
      />
    ),
    [codeById, onPressRow, selectedUsername, viewerId],
  );

  const loading = board === undefined || (board !== null && grid === undefined);

  return (
    <FlatList
      contentContainerClassName="px-4"
      contentContainerStyle={[
        { paddingBottom: 32 + CHROME_END_PADDING },
        twoColumns ? undefined : READABLE_COLUMN,
      ]}
      data={board?.entries ?? []}
      extraData={selectedUsername}
      ItemSeparatorComponent={RowSeparator}
      keyExtractor={keyExtractor}
      ListEmptyComponent={
        loading ? (
          <LoadingScreen />
        ) : (
          <EmptyState icon="trophy-outline" title="No season picks" />
        )
      }
      ListHeaderComponent={
        <View>
          {header}
          {board && board.entries.length > 0 ? (
            <Text className="text-muted mb-2 text-sm">
              {seasonPicksBoardStatus(board)}
            </Text>
          ) : null}
        </View>
      }
      {...scrollProps}
      refreshControl={
        <RefreshControl
          colors={[colors.accent]}
          onRefresh={onRefresh}
          refreshing={refreshing}
          tintColor={colors.accent}
        />
      }
      renderItem={renderItem}
      showsVerticalScrollIndicator={false}
    />
  );
}

function keyExtractor(entry: BoardEntry) {
  return String(entry.userId);
}

const SeasonPicksRow = memo(function SeasonPicksRow({
  entry,
  isViewer,
  selected,
  codeById,
  onPressRow,
}: {
  entry: BoardEntry;
  isViewer: boolean;
  selected: boolean;
  codeById: ReadonlyMap<string, string>;
  onPressRow: (username: string) => void;
}) {
  const name = entry.username ?? ANONYMOUS_NAME;
  const codes = entry.topFive.map((id) => codeById.get(id) ?? '???');
  const points = entry.score ? entry.score.points : null;
  const username = entry.username;
  return (
    <Pressable
      accessibilityLabel={seasonPicksRowLabel({
        rank: entry.rank,
        name,
        points,
        isViewer,
        topFiveCodes: codes,
      })}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      className={`flex-row items-center gap-2.5 px-1 py-2.5 ${
        selected ? 'bg-surface-elevated' : isViewer ? 'bg-accent/10' : ''
      }`}
      disabled={!username}
      onPress={username ? () => onPressRow(username) : undefined}
    >
      <Numeral
        style={{ textAlign: 'center', width: 28 }}
        tone={isViewer ? 'accent' : 'muted'}
        variant="small"
      >
        {entry.rank === null ? '–' : entry.rank}
      </Numeral>
      <Avatar imageUrl={entry.avatarUrl} name={name} size="sm" />
      <View className="min-w-0 flex-1">
        <View className="flex-row items-center gap-1.5">
          <Text
            className="text-foreground shrink text-sm font-semibold"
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
        <Text className="text-muted mt-px text-xs" numberOfLines={1}>
          {codes.map((code, index) => `P${index + 1} ${code}`).join('  ')}
        </Text>
      </View>
      <View className="min-w-11 items-end">
        <Numeral variant="small">{points === null ? '–' : points}</Numeral>
        <Text className="text-muted text-xs font-medium">pts</Text>
      </View>
    </Pressable>
  );
});

function RowSeparator() {
  return <View className="ml-[52px] h-px bg-border" />;
}
