import { StandingRow } from '../components/StandingRow';
import { boardFloor, finalStandings } from '../lib/standings';
import { useRoute, type RouteProp } from '@react-navigation/native';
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

import { nightTrack } from '../components/night/classes';
import { PillSwitch } from '../components/night/PillSwitch';

import { EmptyState } from '../components/ui/EmptyState';
import { FlagImage } from '../components/ui/FlagImage';
import { LoadingScreen } from '../components/ui/LoadingScreen';
import {
  CHROME_END_PADDING,
  CollapsingChrome,
  TabChrome,
} from '../components/ui/TabChrome';
import { TwoPane } from '../components/ui/TwoPane';
import { useHideOnScroll } from '../hooks/useHideOnScroll';
import type { ConvexId } from '../integrations/convex/api';
import { api } from '../integrations/convex/api';
import { captureAnalyticsEvent } from '../lib/analytics';
import { READABLE_COLUMN } from '../lib/layout';
import { useContentWidth, useLayoutClass } from '../lib/useLayoutClass';
import { useIsSignedIn } from '../lib/useIsSignedIn';
import { useRefreshSpinner } from '../lib/useRefreshSpinner';
import { useNow } from '../lib/useNow';
import type { LeaderboardStackParamList } from '../navigation/types';
import { useMobileConfig } from '../providers/mobile-config';
import { colors } from '../theme/tokens';
import { PublicProfileView } from './PublicProfileScreen';
import { ActivityIndicator, FlatList, Pressable, Text, View } from '../tw';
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
  helmetColor?: string | null;
  carColor?: string | null;
  accessory?: string | null;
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
const TRACK_RADIUS = 20;

type TimeOption = {
  value: TimeScope;
  label: string;
  accessibilityLabel?: string;
};
const TIME_OPTIONS: readonly TimeOption[] = [
  { value: 'season', label: 'Season' },
  { value: 'weekend', label: 'Weekend', accessibilityLabel: 'Race weekend' },
];
/**
 * The season picks board joins the switch only once the backend says season
 * picks are announced and they have locked (`seasonPicksBoardVisible`).
 */
const TIME_OPTIONS_WITH_SEASON_PICKS: readonly TimeOption[] = [
  ...TIME_OPTIONS,
  {
    value: 'season_picks',
    label: 'Picks',
    accessibilityLabel: 'Season picks',
  },
];
const SCOPE_OPTIONS = [
  { value: 'global', label: 'Global' },
  { value: 'following', label: 'Following' },
] as const;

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
  // Lets both switches share a row on a folded iPhone Duo and small phones.
  const switchSize = useContentWidth() < 400 ? 'xs' : 'sm';
  const [pickedUsername, setPickedUsername] = useState<string | null>(null);
  useEffect(() => {
    if (!route.params) {
      return;
    }
    // Synchronize a mounted tab with an external notification navigation event.
    // oxlint-disable-next-line react/set-state-in-effect
    setChosenRaceId(route.params.raceId ?? null);
    setTimeChoice(
      route.params.time ?? (route.params.raceId ? 'weekend' : null),
    );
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
  const completed = finalStandings(defaultRace?.season, currentSeason);
  const probeWeekend =
    timeChoice === null &&
    defaultRace != null &&
    currentSeason !== undefined &&
    !completed;
  const defaultWeekendProbe = useQuery(
    api.leaderboards.getCombinedRaceLeaderboard,
    convexEnabled && probeWeekend ? { raceId: defaultRace._id } : 'skip',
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
    chosenTime ?? (probeWeekend && weekendHasScores ? 'weekend' : 'season');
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
      <View className="flex-1">
        <TabChrome title="Leaderboard" twoPane />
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
    (currentSeason === undefined ||
      defaultRace === undefined ||
      (probeWeekend && defaultWeekendProbe === undefined))
  ) {
    return (
      <View className="flex-1">
        <TabChrome title="Leaderboard" twoPane />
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

  const viewerEntry =
    timeScope === 'season' ? (activeSeason?.viewerEntry ?? null) : null;
  // Kept once the page that has them arrives, or the list would jump up a row
  // under the reader's thumb.
  const viewerOutsideTop = Boolean(
    viewerEntry && !activeSeason?.entries.some((e) => e.isViewer),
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
  const final =
    timeScope === 'season' && finalStandings(boardSeason, currentSeason);
  const rowContext = {
    leaderPoints: entries[0]?.rank === 1 ? entries[0].points : undefined,
    from: timeScope === 'season' ? boardFloor(activeSeason?.entries ?? []) : 0,
    final: final && scope === 'global',
    onPress: handleRowPress,
  };
  const subtitle =
    timeScope === 'weekend' && selectedRace
      ? selectedRace.name
      : `${boardSeason ? `${boardSeason} ` : ''}${final ? 'final standings' : 'season standings'}${
          totalCount > 0
            ? ` · ${totalCount.toLocaleString()} ${totalCount === 1 ? 'player' : 'players'}`
            : ''
        }`;

  const isBoardLoading =
    timeScope === 'weekend'
      ? selectedRace != null && activeWeekend === undefined
      : activeSeason === undefined;

  const filters = (
    <View className="mb-3 gap-2.5">
      <View className="flex-row flex-wrap items-center justify-between gap-2">
        <PillSwitch
          accessibilityLabel="Which board"
          onChange={(v) => {
            changeFilter('time', v);
            setTimeChoice(v);
          }}
          options={
            showSeasonPicks ? TIME_OPTIONS_WITH_SEASON_PICKS : TIME_OPTIONS
          }
          size={switchSize}
          value={timeScope}
        />
        {isSignedIn && timeScope !== 'season_picks' ? (
          <PillSwitch
            accessibilityLabel="Which players"
            onChange={(v) => {
              changeFilter('scope', v);
              setScope(v);
            }}
            options={SCOPE_OPTIONS}
            size={switchSize}
            value={scope}
          />
        ) : null}
      </View>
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
                // 38pt chips in a strip: vertical slop only, so neighbours
                // do not overlap.
                hitSlop={{ top: 4, bottom: 4 }}
                onLayout={({ nativeEvent }) => {
                  roundPositions.current[race._id] = nativeEvent.layout.x;
                  if (isSelected) {
                    roundScroll.current?.scrollTo({
                      x: Math.max(0, nativeEvent.layout.x - 120),
                      animated: false,
                    });
                  }
                }}
                className={`min-h-[38px] flex-row items-center gap-1.5 rounded-full border-[3px] border-ink px-2.5 py-1 ${
                  isSelected
                    ? 'bg-foreground active:bg-foreground'
                    : 'bg-panel active:bg-row-hover'
                }`}
                key={race._id}
                onPress={() => {
                  changeFilter('race', race.slug);
                  setChosenRaceId(race._id);
                }}
              >
                <FlagImage raceSlug={race.slug} />
                <Text
                  className={`text-[15px] font-black ${
                    isSelected ? 'text-ink' : 'text-muted'
                  }`}
                >
                  R{race.round}
                </Text>
              </Pressable>
            );
          })}
        </NativeScrollView>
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
        data={entries}
        extraData={selectedUsername}
        keyExtractor={(item) => String(item.userId)}
        ListEmptyComponent={
          !isBoardLoading ? (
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
            <View className="pt-2">{filters}</View>
            <View className="mb-2.5 flex-row flex-wrap items-center gap-2">
              <View className="min-h-[24px] min-w-[150px] flex-1 flex-row items-center gap-2">
                {/* The season line has no flag; an empty slot indented it. */}
                {timeScope === 'weekend' && selectedRace ? (
                  <FlagImage raceSlug={selectedRace.slug} />
                ) : null}
                <Text className="text-foreground flex-1 text-[16px] leading-[20px] font-bold">
                  {subtitle}
                </Text>
              </View>
              {/* Only once the weekend has more than one scored session: with one,
          that session's board and the whole weekend's are the same list. */}
              {timeScope === 'weekend' &&
              selectedRaceId != null &&
              (sessionBreakdown?.sessions.length ?? 0) > 1 ? (
                <PillSwitch
                  accessibilityLabel="Which session"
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
            </View>
            {isBoardLoading ? <LoadingScreen /> : null}
            {viewerOutsideTop && viewerEntry ? (
              <View className={`mb-2.5 ${nightTrack}`}>
                <StandingRow {...rowContext} entry={viewerEntry} last />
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
            progressBackgroundColor={colors.surface}
            refreshing={refreshing}
            tintColor={colors.accent}
          />
        }
        // The list is the track: each lane carries its piece of the outline.
        renderItem={({ item, index }) => {
          const last = index === entries.length - 1;
          return (
            <View
              className="overflow-hidden border-ink"
              style={{
                borderBottomLeftRadius: last ? TRACK_RADIUS : 0,
                borderBottomRightRadius: last ? TRACK_RADIUS : 0,
                borderBottomWidth: last ? 4 : 0,
                borderLeftWidth: 4,
                borderRightWidth: 4,
                borderTopLeftRadius: index === 0 ? TRACK_RADIUS : 0,
                borderTopRightRadius: index === 0 ? TRACK_RADIUS : 0,
                borderTopWidth: index === 0 ? 4 : 0,
              }}
            >
              <StandingRow
                {...rowContext}
                entry={item}
                last={last}
                selected={twoColumns && item.username === selectedUsername}
              />
            </View>
          );
        }}
        // Lanes are drawings: a screen and a bit first, the rest as they come.
        initialNumToRender={12}
        windowSize={9}
        showsVerticalScrollIndicator={false}
      />
    );

  return (
    <CollapsingChrome
      chrome={<TabChrome title="Leaderboard" twoPane />}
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
      return <EmptyState icon="calendar-outline" title="No races yet" />;
    }
    if (weekend?.status === 'locked') {
      return (
        <EmptyState
          icon="lock-closed-outline"
          title="Sign in to see this board"
        />
      );
    }
    if (scope === 'following') {
      return (
        <EmptyState
          body={
            selectedRace?.status === 'finished'
              ? undefined
              : 'Follow players to see them here.'
          }
          icon="people-outline"
          title={
            selectedRace?.status === 'finished'
              ? 'Nobody you follow made picks this weekend'
              : 'No one here yet'
          }
        />
      );
    }
    return (
      <EmptyState
        body={
          selectedRace?.status === 'finished'
            ? undefined
            : 'Scores appear after each session.'
        }
        icon="trophy-outline"
        title={
          selectedRace?.status === 'finished'
            ? 'Nobody made picks this weekend'
            : 'No scores yet'
        }
      />
    );
  }

  if (scope === 'following') {
    return (
      <EmptyState
        body="Follow players to see them here."
        icon="people-outline"
        title="No one here yet"
      />
    );
  }
  return (
    <EmptyState
      body="Scores appear after each session."
      icon="trophy-outline"
      title="No scores yet"
    />
  );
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
