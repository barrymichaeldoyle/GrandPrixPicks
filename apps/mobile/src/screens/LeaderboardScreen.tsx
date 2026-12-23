import { useRoute, type RouteProp } from '@react-navigation/native';
import { Ionicons } from '../components/ui/Ionicons';
import type { NavigationProp } from '@react-navigation/native';
import { useNavigation } from '@react-navigation/native';
import { useConvex } from 'convex/react';
import { useQuery } from '../integrations/convex/query';
import * as Haptics from 'expo-haptics';
import { hasProfile } from '@grandprixpicks/shared/displayName';
// Manual memo on purpose: mobile has no React Compiler.
// oxlint-disable-next-line no-restricted-imports
import { useCallback, useEffect, useRef, useState } from 'react';
import type { ScrollViewInstance } from 'react-native';
import { ScrollView as NativeScrollView, RefreshControl } from 'react-native';

import { Avatar } from '../components/ui/Avatar';
import { EmptyState } from '../components/ui/EmptyState';
import { FlagImage } from '../components/ui/FlagImage';
import { LoadingScreen } from '../components/ui/LoadingScreen';
import { Numeral } from '../components/ui/Numeral';
import {
  CHROME_END_PADDING,
  CollapsingChrome,
  TabChrome,
} from '../components/ui/TabChrome';
import { SegmentedTabs } from '../components/ui/SegmentedTabs';
import { SlantedStripe } from '../components/ui/SlantedStripe';
import { TwoPane } from '../components/ui/TwoPane';
import { useHideOnScroll } from '../hooks/useHideOnScroll';
import type { ConvexId } from '../integrations/convex/api';
import { api } from '../integrations/convex/api';
import { captureAnalyticsEvent } from '../lib/analytics';
import { READABLE_COLUMN } from '../lib/layout';
import { useLayoutClass } from '../lib/useLayoutClass';
import { useIsSignedIn } from '../lib/useIsSignedIn';
import { useRefreshSpinner } from '../lib/useRefreshSpinner';
import { useNow } from '../lib/useNow';
import type { LeaderboardStackParamList } from '../navigation/types';
import { useMobileConfig } from '../providers/mobile-config';
import { colors } from '../theme/tokens';
import { PublicProfileView } from './PublicProfileScreen';
import { ActivityIndicator, FlatList, Pressable, Text, View } from '../tw';
import { leaderboardRowLabel } from '../lib/leaderboardRowLabel';
import { formatWeekendCount, ordinal } from '@grandprixpicks/shared/counts';
import {
  isRaceSelectableForLeaderboard,
  SESSION_LABELS_SHORT,
} from '@grandprixpicks/shared/sessions';
import {
  defaultSessionScope,
  type SessionScope,
} from '@grandprixpicks/shared/sessionScope';
import { SeasonPicksBoard } from '../components/seasonPicks/SeasonPicksBoard';
import { seasonPicksBoardVisible } from '../lib/seasonPicks';
import { useSeasonPicksStatus } from '../lib/useSeasonPicksStatus';

type TimeScope = 'weekend' | 'season' | 'season_picks';
type Scope = 'global' | 'following';

type Entry = {
  rank: number;
  userId: ConvexId<'users'>;
  username: string;
  displayName?: string;
  avatarUrl?: string;
  points: number;
  raceCount?: number;
  isViewer?: boolean;
};

type SeasonResult = {
  /** The season ranked; absent from a backend older than this field. */
  season?: number;
  entries: Entry[];
  totalCount?: number;
  hasMore?: boolean;
  viewerEntry?: Entry | null;
};

type WeekendResult = {
  status: 'visible' | 'locked';
  reason: 'sign_in' | 'no_prediction' | null;
  entries: Entry[];
};

type RaceLite = {
  _id: ConvexId<'races'>;
  name: string;
  slug: string;
  round: number;
  season: number;
  status: string;
  hasSprint?: boolean;
  sprintQualiLockAt?: number;
  qualiLockAt?: number;
};

const PAGE_SIZE = 50;

const TIME_OPTIONS: ReadonlyArray<{ value: TimeScope; label: string }> = [
  { value: 'weekend', label: 'Race Weekend' },
  { value: 'season', label: 'Season' },
];
/**
 * The season picks board joins the switch only once the backend says season
 * picks are announced and they have locked (`seasonPicksBoardVisible`).
 */
const TIME_OPTIONS_WITH_SEASON_PICKS: ReadonlyArray<{
  value: TimeScope;
  label: string;
}> = [...TIME_OPTIONS, { value: 'season_picks', label: 'Season picks' }];
const SCOPE_OPTIONS = [
  { value: 'global', label: 'Global' },
  { value: 'following', label: 'Following' },
] as const;

function entrySubline(entry: Entry): string | null {
  // One total against a count of weekends, as web's leaderboard shows it. It
  // used to split the total back into "x Top 5 · y H2H", which is the one
  // thing a combined board is for not doing.
  if (entry.raceCount) {
    return formatWeekendCount(entry.raceCount);
  }
  return null;
}

export function LeaderboardScreen() {
  const { convexEnabled } = useMobileConfig();
  const navigation = useNavigation<NavigationProp<LeaderboardStackParamList>>();
  const convex = useConvex();
  const { refreshing, onRefresh } = useRefreshSpinner();
  const now = useNow(60_000);

  const route =
    useRoute<RouteProp<LeaderboardStackParamList, 'LeaderboardMain'>>();
  const [timeChoice, setTimeChoice] = useState<TimeScope | null>(null);
  const roundScroll = useRef<ScrollViewInstance>(null);
  const roundPositions = useRef<Record<string, number>>({});
  const isSignedIn = useIsSignedIn();
  // Following is a list of the viewer's follows, so signed out there is
  // nothing to narrow to. The control went away rather than show an empty
  // board whose advice was to follow players from their profile.
  const [chosenScope, setScope] = useState<Scope>('global');
  const scope: Scope = isSignedIn ? chosenScope : 'global';
  const [chosenRaceId, setChosenRaceId] = useState<string | null>(null);
  const hide = useHideOnScroll();
  // Two columns put the player a row opens beside the board instead of
  // pushing them over it, so a reader can run down the standings comparing.
  const twoColumns = useLayoutClass() === 'expanded';
  const [pickedUsername, setPickedUsername] = useState<string | null>(null);
  useEffect(() => {
    if (!route.params) {
      return;
    }
    // Synchronize a mounted tab with an external notification navigation event.
    // oxlint-disable-next-line react/set-state-in-effect
    setChosenRaceId(route.params.raceId ?? null);
    setTimeChoice(route.params.time ?? 'weekend');
  }, [route.params]);

  const defaultRace = useQuery(
    api.races.getWeekendLeaderboardRace,
    convexEnabled ? {} : 'skip',
  ) as RaceLite | null | undefined;
  const currentSeason = useQuery(
    api.races.listCurrentSeason,
    convexEnabled ? {} : 'skip',
  );
  const allRaces = currentSeason?.races as RaceLite[] | undefined;

  const selectedRace =
    allRaces?.find((r) => r._id === chosenRaceId) ?? defaultRace ?? null;
  const selectedRaceId = selectedRace?._id;
  // A session chosen for one race does not carry to the next: each weekend
  // opens on its own default, as on web.
  const [chosenSession, setChosenSession] = useState<{
    raceId: string;
    scope: SessionScope;
  } | null>(null);
  useEffect(() => {
    const x = selectedRaceId
      ? roundPositions.current[selectedRaceId]
      : undefined;
    if (x !== undefined) {
      roundScroll.current?.scrollTo({
        x: Math.max(0, x - 120),
        animated: false,
      });
    }
  }, [selectedRaceId]);

  // Probes the default race's combined board. Bare visits default to the
  // weekend tab only when that board has something to show — mid-weekend
  // before results, season standings beat an empty board (matches web).
  const defaultWeekendProbe = useQuery(
    api.leaderboards.getCombinedRaceLeaderboard,
    convexEnabled && defaultRace ? { raceId: defaultRace._id } : 'skip',
  ) as WeekendResult | undefined;

  const weekendHasScores =
    defaultWeekendProbe?.status === 'visible' &&
    defaultWeekendProbe.entries.length > 0;
  // Signed-in only and gated on the backend's answer; see useSeasonPicksStatus.
  const seasonPicks = useSeasonPicksStatus();
  // `seasonPicksBoardVisible` requires `announced`, and the status query skips
  // for a guest, so it is false signed out too.
  const showSeasonPicks = seasonPicksBoardVisible(seasonPicks.status, now);
  const chosenTime: TimeScope | null =
    timeChoice === 'season_picks' && !showSeasonPicks ? 'season' : timeChoice;
  const timeScope: TimeScope =
    chosenTime ?? (weekendHasScores ? 'weekend' : 'season');
  const me = useQuery(api.users.me, timeScope === 'season_picks' ? {} : 'skip');

  function isActive(t: TimeScope, s: Scope) {
    return convexEnabled && timeScope === t && scope === s;
  }

  // Season boards (one live subscription per view; the rest are skipped)
  const seasonCombinedGlobal = useQuery(
    api.leaderboards.getCombinedSeasonLeaderboard,
    isActive('season', 'global') ? { limit: PAGE_SIZE } : 'skip',
  ) as SeasonResult | undefined;

  const seasonCombinedFollowing = useQuery(
    api.leaderboards.getFriendsCombinedLeaderboard,
    isActive('season', 'following') ? { limit: PAGE_SIZE } : 'skip',
  ) as SeasonResult | undefined;

  // Which sessions this weekend scored, and which of them the viewer played
  // (web `sessionScope`): a player who only played one opens on that session,
  // not on a whole-weekend board that ranks them below everyone who played
  // four.
  const sessionBreakdown = useQuery(
    api.leaderboards.getRaceSessionBreakdown,
    timeScope === 'weekend' && selectedRaceId != null
      ? { raceId: selectedRaceId }
      : 'skip',
  );
  const sessionScope: SessionScope =
    chosenSession && chosenSession.raceId === selectedRaceId
      ? chosenSession.scope
      : defaultSessionScope(sessionBreakdown);

  // Weekend boards — `friendsOnly` narrows to followed players
  const weekendArgs =
    selectedRaceId != null
      ? {
          raceId: selectedRaceId,
          ...(scope === 'following' ? { friendsOnly: true } : {}),
          ...(sessionScope === 'all' ? {} : { sessionType: sessionScope }),
        }
      : null;
  const weekendCombined = useQuery(
    api.leaderboards.getCombinedRaceLeaderboard,
    timeScope === 'weekend' && weekendArgs ? weekendArgs : 'skip',
  ) as WeekendResult | undefined;

  // Season pagination — extra pages fetched imperatively and appended.
  const viewKey = `${timeScope}:${scope}:${selectedRaceId ?? ''}:${sessionScope}`;
  const [extraEntries, setExtraEntries] = useState<Entry[]>([]);
  const [pagedOffset, setPagedOffset] = useState(PAGE_SIZE);
  const [pagedHasMore, setPagedHasMore] = useState<boolean | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const viewKeyRef = useRef(viewKey);
  useEffect(() => {
    viewKeyRef.current = viewKey;
  }, [viewKey]);

  useEffect(() => {
    // A new board identity resets the imperative pagination accumulator.
    // oxlint-disable-next-line react/set-state-in-effect
    setExtraEntries([]);
    setPagedOffset(PAGE_SIZE);
    setPagedHasMore(null);
  }, [viewKey]);

  const seasonQueryForView =
    scope === 'global'
      ? api.leaderboards.getCombinedSeasonLeaderboard
      : api.leaderboards.getFriendsCombinedLeaderboard;
  const activeSeason =
    scope === 'global' ? seasonCombinedGlobal : seasonCombinedFollowing;
  const activeWeekend = weekendCombined;

  async function loadMoreSeason() {
    if (
      timeScope !== 'season' ||
      loadingMore ||
      !activeSeason ||
      !(pagedHasMore ?? activeSeason.hasMore)
    ) {
      return;
    }
    setLoadingMore(true);
    const requestedFor = viewKey;
    try {
      const more = (await convex.query(seasonQueryForView, {
        limit: PAGE_SIZE,
        offset: pagedOffset,
      })) as SeasonResult;
      // The board may have changed while this was in flight (Global to
      // Following, say): its rows belong to the board that asked.
      if (viewKeyRef.current !== requestedFor) {
        return;
      }
      setExtraEntries((prev) => [...prev, ...more.entries]);
      setPagedOffset((prev) => prev + PAGE_SIZE);
      setPagedHasMore(more.hasMore ?? false);
    } catch {
      // Offline at the end of the list. The next scroll there retries; this
      // used to be an unhandled rejection every time `onEndReached` fired.
    } finally {
      setLoadingMore(false);
    }
  }

  // Stable, for the memoised season picks rows (no React Compiler here).
  const handleRowPress = useCallback(
    (username?: string) => {
      // A player without a username has no profile to open.
      if (!hasProfile(username)) {
        return;
      }
      void Haptics.selectionAsync();
      captureAnalyticsEvent('leaderboard_player_opened');
      if (twoColumns) {
        setPickedUsername(username);
        return;
      }
      navigation.navigate('PublicProfile', { username });
    },
    [navigation, twoColumns],
  );

  function changeFilter(filter: string, value: string) {
    captureAnalyticsEvent('leaderboard_filter_changed', { filter, value });
  }

  if (!convexEnabled) {
    return (
      <View className="flex-1 bg-page">
        <TabChrome title="Leaderboard" />
        <EmptyState
          body="Configure Convex to see standings."
          icon="trophy-outline"
          title="Not connected"
        />
      </View>
    );
  }

  // Block until the default view is resolved so the tab doesn't flash from
  // Season to Weekend once the probe lands (web resolves this in its loader).
  if (
    timeChoice === null &&
    (defaultRace === undefined ||
      (defaultRace !== null && defaultWeekendProbe === undefined))
  ) {
    return (
      <View className="flex-1 bg-page">
        <TabChrome title="Leaderboard" />
        <LoadingScreen />
      </View>
    );
  }

  const selectableRaces = (allRaces ?? [])
    .filter((r) => isRaceSelectableForLeaderboard(r, now))
    .concat(
      defaultRace && !(allRaces ?? []).some((r) => r._id === defaultRace._id)
        ? [defaultRace]
        : [],
    )
    .sort((a, b) => a.round - b.round);

  // Page one is live and the pages after it are snapshots, so a player who
  // moved across a page boundary can be in both. List them once, where the
  // live page puts them.
  const seasonEntries = activeSeason
    ? uniqueByUser([...activeSeason.entries, ...extraEntries])
    : [];
  const entries: Entry[] =
    timeScope === 'weekend'
      ? activeWeekend?.status === 'visible'
        ? activeWeekend.entries
        : []
      : seasonEntries;

  const podium = entries.slice(0, 3);
  const rest = entries.slice(3);

  const viewerEntry =
    timeScope === 'season' ? (activeSeason?.viewerEntry ?? null) : null;
  const viewerOutsideTop = Boolean(
    viewerEntry && !entries.some((e) => e.isViewer),
  );

  // The detail column is never empty while the board has rows: until a row is
  // tapped it shows the viewer, or the leader for a guest or a board the
  // viewer is not on.
  const selectedUsername = twoColumns
    ? (pickedUsername ??
      (viewerEntry ?? entries.find((e) => e.isViewer) ?? entries[0])
        ?.username ??
      null)
    : null;

  const totalCount =
    timeScope === 'season' ? (activeSeason?.totalCount ?? 0) : 0;
  // The season the board ranked: between seasons the calendar's season is
  // already next year while the standings are still this year's.
  const boardSeason = activeSeason?.season ?? currentSeason?.season;
  const subtitle =
    timeScope === 'weekend' && selectedRace
      ? selectedRace.name
      : `${boardSeason ? `${boardSeason} ` : ''}Season${
          totalCount > 0
            ? ` · ${totalCount.toLocaleString()} ${totalCount === 1 ? 'player' : 'players'}`
            : ''
        }`;

  const isBoardLoading =
    timeScope === 'weekend'
      ? selectedRace != null && activeWeekend === undefined
      : activeSeason === undefined;

  const filters = (
    <View className="mb-4 gap-2.5">
      <SegmentedTabs
        onChange={(v) => {
          changeFilter('time', v);
          setTimeChoice(v);
        }}
        options={
          showSeasonPicks ? TIME_OPTIONS_WITH_SEASON_PICKS : TIME_OPTIONS
        }
        value={timeScope}
      />
      {timeScope === 'weekend' && selectableRaces.length > 1 ? (
        <NativeScrollView
          contentContainerStyle={{ gap: 8 }}
          ref={roundScroll}
          onContentSizeChange={() =>
            roundScroll.current?.scrollTo({
              x: Math.max(
                0,
                (roundPositions.current[selectedRaceId ?? ''] ?? 0) - 120,
              ),
              animated: false,
            })
          }
          horizontal
          showsHorizontalScrollIndicator={false}
        >
          {selectableRaces.map((race) => {
            const isSelected = race._id === selectedRaceId;
            return (
              <Pressable
                // "R12" beside a flag is read as "R12"; say which race it is.
                accessibilityLabel={`Round ${race.round}, ${race.name}`}
                accessibilityRole="button"
                accessibilityState={{ selected: isSelected }}
                // 30pt chips in a strip: vertical slop only, so neighbours
                // do not overlap.
                hitSlop={{ top: 7, bottom: 7 }}
                onLayout={({ nativeEvent }) => {
                  roundPositions.current[race._id] = nativeEvent.layout.x;
                  if (isSelected) {
                    roundScroll.current?.scrollTo({
                      x: Math.max(0, nativeEvent.layout.x - 120),
                      animated: false,
                    });
                  }
                }}
                className={`flex-row items-center gap-1.5 rounded-full border px-2.5 py-1.5 ${
                  isSelected
                    ? 'border-button-accent bg-button-accent'
                    : 'border-border'
                }`}
                key={race._id}
                onPress={() => {
                  changeFilter('race', race.slug);
                  setChosenRaceId(race._id);
                }}
              >
                <FlagImage raceSlug={race.slug} />
                <Text
                  className={`text-xs font-bold ${
                    isSelected ? 'text-text-on-accent' : 'text-muted'
                  }`}
                >
                  R{race.round}
                </Text>
              </Pressable>
            );
          })}
        </NativeScrollView>
      ) : null}
      {/* Only once the weekend has more than one scored session: with one,
          that session's board and the whole weekend's are the same list. */}
      {timeScope === 'weekend' &&
      selectedRaceId != null &&
      (sessionBreakdown?.sessions.length ?? 0) > 1 ? (
        <SegmentedTabs
          onChange={(v) => {
            changeFilter('session', v);
            setChosenSession({ raceId: selectedRaceId, scope: v });
          }}
          options={[
            { value: 'all' as SessionScope, label: 'All' },
            ...(sessionBreakdown?.sessions ?? []).map((session) => ({
              value: session.sessionType as SessionScope,
              label: SESSION_LABELS_SHORT[session.sessionType],
            })),
          ]}
          value={sessionScope}
        />
      ) : null}
      {isSignedIn && timeScope !== 'season_picks' ? (
        <SegmentedTabs
          onChange={(v) => {
            changeFilter('scope', v);
            setScope(v);
          }}
          options={SCOPE_OPTIONS}
          value={scope}
        />
      ) : null}
    </View>
  );

  const board =
    timeScope === 'season_picks' ? (
      <SeasonPicksBoard
        header={<View className="pt-3">{filters}</View>}
        onPressRow={handleRowPress}
        onRefresh={onRefresh}
        refreshing={refreshing}
        scrollProps={twoColumns ? undefined : hide.scrollProps}
        selectedUsername={pickedUsername}
        twoColumns={twoColumns}
        viewerId={me?._id}
      />
    ) : (
      <FlatList
        contentContainerClassName="px-4"
        contentContainerStyle={[
          { paddingBottom: 32 + CHROME_END_PADDING },
          twoColumns ? undefined : READABLE_COLUMN,
        ]}
        data={rest}
        extraData={selectedUsername}
        ItemSeparatorComponent={RowSeparator}
        keyExtractor={(item) => String(item.userId)}
        ListEmptyComponent={
          podium.length === 0 && !isBoardLoading ? (
            <BoardEmptyState
              defaultRace={defaultRace ?? null}
              scope={scope}
              selectedRace={selectedRace}
              timeScope={timeScope}
              weekend={activeWeekend}
            />
          ) : undefined
        }
        // Held while the season has more rows, not only during a request, so
        // the list's height does not change under the reader's thumb.
        ListFooterComponent={
          timeScope === 'season' && (pagedHasMore ?? activeSeason?.hasMore) ? (
            <View className="h-14 items-center justify-center">
              {loadingMore ? (
                <ActivityIndicator color={colors.textMuted} />
              ) : null}
            </View>
          ) : undefined
        }
        ListHeaderComponent={
          <View>
            <View className="flex-row items-center gap-2 py-3">
              {/* The season line has no flag; an empty slot indented it. */}
              {timeScope === 'weekend' && selectedRace ? (
                <View className="h-5 w-[30px] shrink-0">
                  <FlagImage raceSlug={selectedRace.slug} />
                </View>
              ) : null}
              <Text className="text-muted flex-1 text-[13px] leading-[18px]">
                {subtitle}
              </Text>
            </View>
            {filters}
            {podium.length > 0 ? (
              <View className="mb-1">
                {podium.map((entry) => (
                  <PodiumRow
                    entry={entry}
                    key={String(entry.userId)}
                    onPress={() => handleRowPress(entry.username)}
                    selected={entry.username === selectedUsername}
                  />
                ))}
                {viewerOutsideTop && viewerEntry ? (
                  <View className="mt-2.5 rounded-lg border border-accent px-2">
                    <Text className="mt-2 text-xs font-medium text-accent">
                      Your rank
                    </Text>
                    <BoardRow
                      entry={viewerEntry}
                      onPress={() => handleRowPress(viewerEntry.username)}
                      selected={viewerEntry.username === selectedUsername}
                    />
                  </View>
                ) : null}
              </View>
            ) : null}
          </View>
        }
        onEndReached={() => void loadMoreSeason()}
        // Two screens ahead: at one, a flick reached the end before the page.
        onEndReachedThreshold={2}
        // One bar over two columns: see the same note on Home.
        {...(twoColumns ? {} : hide.scrollProps)}
        refreshControl={
          <RefreshControl
            colors={[colors.accent]}
            onRefresh={onRefresh}
            refreshing={refreshing}
            tintColor={colors.accent}
          />
        }
        renderItem={({ item }) => (
          <BoardRow
            entry={item}
            onPress={() => handleRowPress(item.username)}
            selected={item.username === selectedUsername}
          />
        )}
        showsVerticalScrollIndicator={false}
      />
    );

  return (
    <CollapsingChrome
      chrome={<TabChrome title="Leaderboard" />}
      sheetStyle={hide.sheetStyle}
    >
      {twoColumns ? (
        <TwoPane
          main={board}
          side={
            selectedUsername ? (
              <PublicProfileView
                key={selectedUsername}
                username={selectedUsername}
              />
            ) : null
          }
        />
      ) : (
        board
      )}
    </CollapsingChrome>
  );
}

function BoardEmptyState({
  timeScope,
  scope,
  defaultRace,
  selectedRace,
  weekend,
}: {
  timeScope: TimeScope;
  scope: Scope;
  defaultRace: RaceLite | null;
  selectedRace: RaceLite | null;
  weekend: WeekendResult | undefined;
}) {
  if (timeScope === 'weekend') {
    if (!defaultRace) {
      return (
        <EmptyState
          body="Weekend leaderboards will appear once the season begins."
          icon="calendar-outline"
          title="No races yet"
        />
      );
    }
    if (weekend?.status === 'locked') {
      return (
        <EmptyState
          body="Weekend standings unlock once you've submitted picks for this race. Make your picks on Home."
          icon="lock-closed-outline"
          title="Make picks to see this board"
        />
      );
    }
    if (scope === 'following') {
      return (
        <EmptyState
          body={
            selectedRace?.status === 'finished'
              ? 'None of the people you follow submitted predictions for this weekend. Browse the global leaderboard to find players to follow.'
              : 'Follow other players from their profile to see them here.'
          }
          icon="people-outline"
          title="No one here yet"
        />
      );
    }
    return (
      <EmptyState
        body={
          selectedRace?.status === 'finished'
            ? 'No predictions were submitted for this weekend.'
            : 'Scores will appear once race results are published.'
        }
        icon="trophy-outline"
        title="No scores yet"
      />
    );
  }

  if (scope === 'following') {
    return (
      <EmptyState
        body="Follow other players from their profile to see a leaderboard of just the people you follow."
        icon="people-outline"
        title="No one here yet"
      />
    );
  }
  return (
    <EmptyState
      body="Standings will appear after the first race results."
      icon="trophy-outline"
      title="No scores yet"
    />
  );
}

function PodiumRow({
  entry,
  onPress,
  selected = false,
}: {
  entry: Entry;
  onPress?: () => void;
  /** The player open in the detail column, in two columns. */
  selected?: boolean;
}) {
  // Flat data colours, the way team colours are. The metallic #FFD700 /
  // #C0C0C0 / #CD7F32 that used to be here are the "gold, silver, bronze"
  // reflex the flat redesign dropped; these podium tokens are the muted
  // versions.
  const placeColor =
    entry.rank === 1
      ? colors.podiumGold
      : entry.rank === 2
        ? colors.podiumSilver
        : colors.podiumBronze;
  const iconName = entry.rank === 1 ? 'trophy' : 'medal';
  // A podium slot holding a rank below third (a filtered board) shows "#n".
  const place =
    entry.rank >= 1 && entry.rank <= 3 ? ordinal(entry.rank) : `#${entry.rank}`;
  const subline = entrySubline(entry);

  return (
    <Pressable
      accessibilityLabel={leaderboardRowLabel({
        rank: entry.rank,
        name: entry.displayName ?? entry.username,
        points: entry.points,
        isViewer: entry.isViewer,
        subline,
      })}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      className={`mb-2 flex-row items-center gap-2.5 overflow-hidden border border-border py-3 pr-3 pl-4 ${rowFill(
        entry.isViewer,
        selected,
      )}`}
      disabled={!onPress}
      onPress={onPress}
    >
      {/* Podium colour in the house stripe, not a skewed 3px rule. A skew
          leans both edges and in proportion to height; web's motif keeps the
          outer edge flush and cants the inner edge by a fixed 5px. */}
      <SlantedStripe color={placeColor} />
      <View className="w-[74px] flex-row items-center gap-2">
        <View
          className="h-9 w-9 items-center justify-center rounded-full"
          style={{ backgroundColor: `${placeColor}26` }}
        >
          <Ionicons color={placeColor} name={iconName} size={17} />
        </View>
        <Text
          className="text-[13px] font-extrabold"
          style={{ color: placeColor }}
        >
          {place}
        </Text>
      </View>
      <Avatar
        imageUrl={entry.avatarUrl}
        name={entry.displayName ?? entry.username}
        size="md"
      />
      <View className="flex-1">
        <View className="flex-row items-center gap-1.5">
          <Text
            className="text-foreground shrink text-sm font-semibold"
            numberOfLines={1}
          >
            {entry.displayName ?? entry.username}
          </Text>
          {entry.isViewer ? (
            <Text className="overflow-hidden rounded-full bg-accent px-1.5 py-px text-xs font-extrabold text-text-on-accent">
              You
            </Text>
          ) : null}
        </View>
        {subline ? (
          <Text className="text-muted mt-px text-xs">{subline}</Text>
        ) : null}
      </View>
      <View className="min-w-11 items-end">
        <Numeral variant="large">{entry.points}</Numeral>
        <Text className="text-muted text-xs font-medium">pts</Text>
      </View>
    </Pressable>
  );
}

function BoardRow({
  entry,
  onPress,
  selected = false,
}: {
  entry: Entry;
  onPress?: () => void;
  /** The player open in the detail column, in two columns. */
  selected?: boolean;
}) {
  const subline = entrySubline(entry);
  return (
    <Pressable
      accessibilityLabel={leaderboardRowLabel({
        rank: entry.rank,
        name: entry.displayName ?? entry.username,
        points: entry.points,
        isViewer: entry.isViewer,
        subline,
      })}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      className={`flex-row items-center gap-2.5 px-1 py-2.5 ${rowFill(
        entry.isViewer,
        selected,
      )}`}
      disabled={!onPress}
      onPress={onPress}
    >
      <Numeral
        style={{ textAlign: 'center', width: 28 }}
        tone={entry.isViewer ? 'accent' : 'muted'}
        variant="small"
      >
        {entry.rank}
      </Numeral>
      <Avatar
        imageUrl={entry.avatarUrl}
        name={entry.displayName ?? entry.username}
        size="sm"
      />
      <View className="flex-1">
        <View className="flex-row items-center gap-1.5">
          <Text
            className="text-foreground shrink text-sm font-semibold"
            numberOfLines={1}
          >
            {entry.displayName ?? entry.username}
          </Text>
          {entry.isViewer ? (
            <Text className="overflow-hidden rounded-full bg-accent px-1.5 py-px text-xs font-extrabold text-text-on-accent">
              You
            </Text>
          ) : null}
        </View>
        {subline ? (
          <Text className="text-muted mt-px text-xs">{subline}</Text>
        ) : null}
      </View>
      <View className="min-w-11 items-end">
        <Numeral variant="small">{entry.points}</Numeral>
        <Text className="text-muted text-xs font-medium">pts</Text>
      </View>
    </Pressable>
  );
}

/**
 * The open row takes the raised surface, over the viewer's tint: the "You"
 * pill still says whose row it is, and one fill per row reads as one state.
 */
function rowFill(isViewer: boolean | undefined, selected: boolean): string {
  if (selected) {
    return 'bg-broadcast-hover';
  }
  return isViewer ? 'bg-accent-muted' : 'bg-broadcast-row';
}

/**
 * Module scope, not an inline arrow: a component defined in render is a new
 * type every render, so every separator in the list remounted each time the
 * screen re-rendered (a page arriving, a filter changing).
 */
function RowSeparator() {
  return <View className="h-[3px] bg-page" />;
}

function uniqueByUser(entries: Entry[]): Entry[] {
  const seen = new Set<string>();
  return entries.filter((entry) => {
    const id = String(entry.userId);
    if (seen.has(id)) {
      return false;
    }
    seen.add(id);
    return true;
  });
}
