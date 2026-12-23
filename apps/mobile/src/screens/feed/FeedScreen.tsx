import {
  compareFeedOrder,
  type FeedGroup,
  groupFeedEvents,
  weekendStarts,
} from '@grandprixpicks/shared/feedGroups';
import { useAuth } from '@clerk/expo';
import { useConvex } from 'convex/react';
import type { NavigationProp } from '@react-navigation/native';
import { useNavigation } from '@react-navigation/native';
import { useQuery } from '../../integrations/convex/query';
// Mobile runs no React Compiler (babel-plugin-react-compiler is neither
// installed nor enabled for Expo), so nothing memoises the list for us. The
// feed is the one screen where that shows: an unmemoised `renderItem` and
// freshly built blocks re-rendered every row on every page load and clock tick.
// oxlint-disable-next-line no-restricted-imports
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';

import type { FeedEvent } from '../../components/feed/FeedEventCard';
import { FeedEmptyState } from '../../components/feed/FeedEmptyState';
import { FeedEventCard } from '../../components/feed/FeedEventCard';
import { AmendmentGroupCard } from '../../components/feed/AmendmentGroupCard';
import { NewsGroupCard } from '../../components/feed/NewsGroupCard';
import { WeekendSplit } from '../../components/feed/WeekendSplit';
import { LiveClassificationCard } from '../../components/feed/live-classification-card';
import type { SessionHeader } from '../../components/feed/SessionGroupCard';
import { SessionGroupCard } from '../../components/feed/SessionGroupCard';
import { PicksConnectedScreen } from '../picks/PicksConnectedScreen';
import { GuestWeekendNews } from '../../components/home/GuestWeekendNews';
import { startLightsDue } from '../../components/home/StartLights';
import { SignedOutHomePanel } from '../../components/home/SignedOutHomePanel';
import { RaceRecapCard } from '../../components/home/RaceRecapCard';
import { SuggestedFollowsSection } from '../../components/home/SuggestedFollowsSection';
import { EmptyState } from '../../components/ui/EmptyState';
import { LoadingScreen } from '../../components/ui/LoadingScreen';
import { TwoPane } from '../../components/ui/TwoPane';
import {
  CHROME_END_PADDING,
  CollapsingChrome,
  TabChrome,
} from '../../components/ui/TabChrome';
import { useHideOnScroll } from '../../hooks/useHideOnScroll';
import type { ConvexId } from '../../integrations/convex/api';
import { api } from '../../integrations/convex/api';
import { captureAnalyticsEvent } from '../../lib/analytics';
import { feedGroupKey, reuseFeedGroups } from '../../lib/feedGroupIdentity';
import { homePaintIsPending } from '../../lib/homePaint';
import { READABLE_COLUMN } from '../../lib/layout';
import { useLayoutClass } from '../../lib/useLayoutClass';
import { useConnectedDraft } from '../../lib/useConnectedDraft';
import { CASCADE_DRAFT_SESSION } from '../picks/picksShared';
import {
  useIsConfirmedSignedOut,
  useIsSignedIn,
} from '../../lib/useIsSignedIn';
import { useHomePaintGate } from '../../lib/useHomePaintGate';
import { useNow } from '../../lib/useNow';
import { useRefreshSpinner } from '../../lib/useRefreshSpinner';
import { bucketWeatherNow } from '../../lib/weatherNow';
import type { HomeStackParamList } from '../../navigation/types';
import { useMobileConfig } from '../../providers/mobile-config';
import { colors } from '../../theme/tokens';
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  ScrollView,
  View,
} from '../../tw';

// Up to 5 reactive pages of feed (5 × 40 = 200 events), matching web.
const MAX_EXTRA_PAGES = 4;

type FeedPage =
  | {
      events: FeedEvent[];
      sessions: Record<string, SessionHeader>;
      hasMore: boolean;
      nextCursor: string | null;
    }
  | null
  | undefined;

export function FeedScreen() {
  const { clerkEnabled, convexEnabled } = useMobileConfig();
  const navigation = useNavigation<NavigationProp<HomeStackParamList>>();
  const { refreshing, onRefresh } = useRefreshSpinner();
  const { isLoaded: authLoaded, userId } = useAuth();
  const isSignedIn = useIsSignedIn();
  const now = useNow(30_000);

  // How many live pages past the first are open, tagged with the viewer like
  // `archive` below, so another account after sign-out/in starts at one page.
  const [extraPages, setExtraPages] = useState<{
    viewerId: string | null | undefined;
    count: number;
  }>({ viewerId: userId, count: 0 });
  const extraPageCount = extraPages.viewerId === userId ? extraPages.count : 0;
  // Pages past the live ones. The first five pages are subscriptions so
  // late scores and amendments update in place; older history is fetched once
  // and appended. Without this the feed ended at 200 events, which a player
  // following a couple of dozen people reaches inside three weekends.
  const convex = useConvex();
  // Tagged with the viewer they were fetched for, so a different account
  // after sign-out/in never sees the previous player's history.
  const [archive, setArchive] = useState<{
    viewerId: string | undefined;
    /** Where the archive begins: the last live page's end when it was read. */
    startCursor: NonNullable<FeedPage>['nextCursor'];
    pages: NonNullable<FeedPage>[];
  }>({ viewerId: undefined, startCursor: null, pages: [] });
  const [archiveLoading, setArchiveLoading] = useState(false);

  const page0 = useQuery(
    api.feed.getPersonalizedFeed,
    convexEnabled ? {} : 'skip',
  ) as FeedPage;
  // Each live page starts where the page above it ends *now*. The cursors
  // used to be copied once when a page was opened, so a new event at the top
  // pushed page one's last event off its end and past page two's frozen
  // start, and it showed on neither until the screen remounted. A page that
  // is re-subscribing under its new cursor keeps showing its last result.
  const page1 = useHeldPage(
    useQuery(
      api.feed.getPersonalizedFeed,
      convexEnabled && extraPageCount >= 1 && page0?.nextCursor
        ? { paginationCursor: page0.nextCursor }
        : 'skip',
    ) as FeedPage,
    extraPageCount >= 1,
  );
  const page2 = useHeldPage(
    useQuery(
      api.feed.getPersonalizedFeed,
      convexEnabled && extraPageCount >= 2 && page1?.nextCursor
        ? { paginationCursor: page1.nextCursor }
        : 'skip',
    ) as FeedPage,
    extraPageCount >= 2,
  );
  const page3 = useHeldPage(
    useQuery(
      api.feed.getPersonalizedFeed,
      convexEnabled && extraPageCount >= 3 && page2?.nextCursor
        ? { paginationCursor: page2.nextCursor }
        : 'skip',
    ) as FeedPage,
    extraPageCount >= 3,
  );
  const page4 = useHeldPage(
    useQuery(
      api.feed.getPersonalizedFeed,
      convexEnabled && extraPageCount >= 4 && page3?.nextCursor
        ? { paginationCursor: page3.nextCursor }
        : 'skip',
    ) as FeedPage,
    extraPageCount >= 4,
  );

  const me = useQuery(api.users.me, convexEnabled ? {} : 'skip');
  const recap = useQuery(api.home.getRaceRecap, convexEnabled ? {} : 'skip');
  const weekend = useQuery(
    api.races.getCurrentWeekend,
    convexEnabled ? {} : 'skip',
  );
  // With no weekend, the season card or the no-race card takes its place
  // (`NoRaceHome`); paint waits for the query that picks between them.
  const offSeason = useQuery(
    api.seasonRecap.getMyOffSeasonRecap,
    convexEnabled && isSignedIn && weekend === null ? {} : 'skip',
  );
  const topPlayers = useQuery(
    api.leaderboards.getCombinedSeasonLeaderboard,
    convexEnabled ? { limit: 6 } : 'skip',
  );

  // Once a guest has drafted a card, the weekend card carries the account
  // prompt itself (the terms of the draft and a sign-in button), so the
  // general panel below would say the same thing twice on one screen.
  const isConfirmedSignedOut = useIsConfirmedSignedOut();
  const guestDraft = useConnectedDraft(
    weekend?.race.slug ?? '',
    CASCADE_DRAFT_SESSION,
    isConfirmedSignedOut && Boolean(weekend),
  );
  const guestHasDraft =
    guestDraft.top5.length > 0 ||
    Object.keys(guestDraft.h2hByMatchup).length > 0;

  const weatherNow = bucketWeatherNow(now);
  // Warms the forecast the weekend card's own row reads, so it paints with
  // the rest of the card rather than a beat later.
  const weatherSlug = weekend?.race.slug;
  const shouldLoadWeather = Boolean(convexEnabled && weatherSlug);
  const weather = useQuery(
    api.weather.getByRaceSlug,
    shouldLoadWeather && weatherSlug
      ? { raceSlug: weatherSlug, now: weatherNow }
      : 'skip',
  );

  // For the Follow button on rows of players the feed added on its own: it is
  // topped up with the players near the viewer on the season board.
  const followedIdList = useQuery(
    api.follows.getViewerFollowedIds,
    convexEnabled && isSignedIn ? {} : 'skip',
  );

  /*
   * Once per mount, with the same three counts web sends: `from_others` is
   * the one that says whether the feed had another person in it. A guest's
   * feed is null and they follow nobody, so theirs go out as zeros without
   * waiting on queries that are skipped for them.
   */
  const feedLoadedRef = useRef(false);
  const feedEventCount =
    page0 === undefined ? undefined : (page0?.events.length ?? 0);
  const myId = me?._id;
  const feedFromOthers = !isSignedIn
    ? 0
    : page0 && myId
      ? page0.events.filter(
          (event) => event.userId !== undefined && event.userId !== myId,
        ).length
      : undefined;
  const followingCount = isSignedIn ? followedIdList?.length : 0;
  useEffect(() => {
    if (
      feedLoadedRef.current ||
      feedEventCount === undefined ||
      feedFromOthers === undefined ||
      followingCount === undefined
    ) {
      return;
    }
    feedLoadedRef.current = true;
    captureAnalyticsEvent('feed_loaded', {
      events: feedEventCount,
      from_others: feedFromOthers,
      following: followingCount,
    });
  }, [feedEventCount, feedFromOthers, followingCount]);

  const allPageData = [page0, page1, page2, page3, page4];
  const activePagesCount = 1 + extraPageCount;
  const activePages = allPageData.slice(0, activePagesCount);
  const archivePages = archive.viewerId === me?._id ? archive.pages : [];
  const isLoadingMore =
    archiveLoading ||
    (activePagesCount > 1 && activePages.some((p) => p === undefined));

  // Only re-derived when a page actually changes. Convex hands back the same
  // page object until its data moves, so the 30-second clock tick, a footer
  // toggle or the viewer's own profile updating no longer rebuild the list.
  const loadedPages = useMemo(
    () => [
      ...activePages.filter((p): p is NonNullable<FeedPage> => p != null),
      ...archivePages,
    ],
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- activePages is a slice of these
    [page0, page1, page2, page3, page4, activePagesCount, archivePages],
  );
  const lastLoadedPage = loadedPages.at(-1);
  const hasMore = lastLoadedPage?.hasMore ?? false;

  // The live pages move as events arrive, but the archive was read once from
  // where the last of them ended then. A new event at the top pushes the last
  // live page's final event past that point, onto no page at all. When the
  // live end moves, the page that now follows it goes in front of the
  // archive; the merge below drops the events the two share.
  const liveEndCursor =
    activePagesCount > MAX_EXTRA_PAGES ? page4?.nextCursor : undefined;
  const bridgingRef = useRef<string | null>(null);
  useEffect(() => {
    if (
      archivePages.length === 0 ||
      !liveEndCursor ||
      liveEndCursor === archive.startCursor ||
      bridgingRef.current === liveEndCursor
    ) {
      return;
    }
    bridgingRef.current = liveEndCursor;
    const viewerId = archive.viewerId;
    convex
      .query(api.feed.getPersonalizedFeed, { paginationCursor: liveEndCursor })
      .then((page) => {
        if (!page) {
          return;
        }
        setArchive((current) =>
          current.viewerId === viewerId
            ? {
                viewerId,
                startCursor: liveEndCursor,
                pages: [page as NonNullable<FeedPage>, ...current.pages],
              }
            : current,
        );
      })
      .catch(() => {
        // The gap stays until the live end moves again or the screen reloads.
      })
      .finally(() => {
        bridgingRef.current = null;
      });
  }, [
    archive.startCursor,
    archive.viewerId,
    archivePages.length,
    convex,
    liveEndCursor,
  ]);

  function handleLoadMore() {
    if (isLoadingMore || !hasMore || !lastLoadedPage?.nextCursor) {
      return;
    }
    const nextCursor = lastLoadedPage.nextCursor;
    captureAnalyticsEvent('feed_paginated', {
      page: activePagesCount + archivePages.length + 1,
    });
    if (activePagesCount > MAX_EXTRA_PAGES) {
      setArchiveLoading(true);
      convex
        .query(api.feed.getPersonalizedFeed, { paginationCursor: nextCursor })
        .then((page) => {
          if (page) {
            setArchive({
              viewerId: me?._id,
              startCursor:
                archivePages.length > 0 ? archive.startCursor : nextCursor,
              pages: [...archivePages, page as NonNullable<FeedPage>],
            });
          }
        })
        .catch(() => {
          // Leave the list as it is; the next scroll to the end retries.
        })
        .finally(() => setArchiveLoading(false));
      return;
    }
    setExtraPages({
      viewerId: userId,
      count: Math.min(MAX_EXTRA_PAGES, extraPageCount + 1),
    });
  }

  const openEvent = useCallback(
    (event: FeedEvent) => {
      captureAnalyticsEvent('feed_event_opened', { type: event.type });
      navigation.navigate('FeedEventDetail', {
        feedEventId: String(event._id),
      });
    },
    [navigation],
  );

  // Feed order (weekend, then time) across pages, and each event once: a
  // reactive page refreshing can briefly hold the boundary event its
  // neighbour also has. Same merge as web's `FeedContent`.
  //
  // Blocks keep their object identity across recomputes (`reuseFeedGroups`),
  // so a new page at the end leaves every row above it untouched. Without
  // that, each "Loading more" re-rendered the whole list at once, and the
  // rows went blank for the frames it took.
  const previousGroupsRef = useRef<FeedGroup<FeedEvent>[]>([]);
  const { groups, startsWeekend, allSessions } = useMemo(() => {
    const allEvents = Array.from(
      new Map(
        loadedPages.flatMap((p) => p.events).map((event) => [event._id, event]),
      ).values(),
    ).sort(compareFeedOrder);
    const sessions: Record<string, SessionHeader> = Object.assign(
      {},
      ...loadedPages.map((p) => p.sessions),
    );
    const next = reuseFeedGroups(
      previousGroupsRef.current,
      groupFeedEvents(allEvents),
    );
    previousGroupsRef.current = next;
    return {
      groups: next,
      // Which cards open a weekend, so the chequer can go above them. Same
      // rule as web, from the same function.
      startsWeekend: weekendStarts(next),
      allSessions: sessions,
    };
  }, [loadedPages]);

  const viewerId = me?._id as ConvexId<'users'> | undefined;
  const followedIds = useMemo(
    () => (followedIdList ? new Set<string>(followedIdList) : undefined),
    [followedIdList],
  );
  const renderItem = useCallback(
    ({ index, item }: { index: number; item: FeedGroup<FeedEvent> }) => (
      <FeedRow
        first={index === 0}
        followedIds={followedIds}
        item={item}
        onOpen={openEvent}
        session={item.kind === 'session' ? allSessions[item.key] : undefined}
        split={startsWeekend[index] ?? false}
        viewerId={viewerId}
      />
    ),
    [allSessions, followedIds, openEvent, startsWeekend, viewerId],
  );

  const discoveryPending =
    topPlayers === undefined &&
    (isSignedIn
      ? page0 != null && page0.events.length === 0
      : weekend === null && startLightsDue(now));
  const weatherPending = shouldLoadWeather && weather === undefined;
  const holdPaint = useHomePaintGate(
    homePaintIsPending({
      authLoaded,
      clerkEnabled,
      convexEnabled,
      signedIn: isSignedIn,
      discoveryPending,
      feed: page0,
      me,
      recap,
      weekend,
      weatherPending,
      ...(isSignedIn && weekend === null ? { offSeason } : {}),
    }),
    isSignedIn ? 'signed-in' : 'signed-out',
  );
  const hide = useHideOnScroll();
  const layoutClass = useLayoutClass();

  if (!convexEnabled) {
    return (
      <View className="flex-1 bg-page">
        <TabChrome brand />
        <View className="px-4 pt-3">
          <EmptyState
            body="Configure your Convex URL to see your feed."
            icon="pulse-outline"
            title="Not connected"
          />
        </View>
      </View>
    );
  }

  if (holdPaint) {
    return (
      <View className="flex-1 bg-page">
        <TabChrome brand />
        <LoadingScreen />
      </View>
    );
  }

  const guestNewsRace = isSignedIn || !weekend ? null : weekend.race;
  // On phones the start lights already carry the sign-in button.
  const inlineSignIn =
    weekend === null && layoutClass !== 'expanded' && startLightsDue(now);
  const showSignedOutPanel =
    groups.length === 0 && !isSignedIn && !guestHasDraft && !inlineSignIn;
  const refreshControl = (
    <RefreshControl
      colors={[colors.accent]}
      onRefresh={onRefresh}
      refreshing={refreshing}
      tintColor={colors.accent}
    />
  );
  const twoColumns = layoutClass === 'expanded';

  const feedList = (
    <FlatList
      contentContainerStyle={[
        { paddingBottom: 24 + CHROME_END_PADDING },
        // In two columns the feed has its own column and no cap to centre in.
        twoColumns ? undefined : READABLE_COLUMN,
      ]}
      data={groups}
      keyExtractor={feedGroupKey}
      ListEmptyComponent={
        isSignedIn && page0 != null ? <FeedEmptyState /> : undefined
      }
      // Reserved for as long as there is more to load, not only while a
      // page is in flight: a footer that came and went with each request
      // changed the list's height under the reader's thumb.
      ListFooterComponent={
        hasMore ? (
          <View className="h-14 items-center justify-center">
            {isLoadingMore ? (
              <ActivityIndicator color={colors.textMuted} />
            ) : null}
          </View>
        ) : undefined
      }
      ListHeaderComponent={
        twoColumns ? (
          <GuestSection
            guestNewsRace={guestNewsRace}
            showSignedOutPanel={showSignedOutPanel}
          />
        ) : (
          <View>
            <WeekendSection isSignedIn={isSignedIn} />
            <GuestSection
              guestNewsRace={guestNewsRace}
              showSignedOutPanel={showSignedOutPanel}
            />
          </View>
        )
      }
      onEndReached={handleLoadMore}
      // Three screens ahead, which is about one page of 40 events: the next
      // page is requested as the reader enters the last one loaded. At 1.5
      // a few flicks still reached the end a second before the page did,
      // and the list sat bouncing on its footer until it landed.
      onEndReachedThreshold={3}
      // Two scrolling columns cannot share one hide-on-scroll offset, and a
      // tablet has the height to keep the bar, so it only hides in one.
      {...(twoColumns ? {} : hide.scrollProps)}
      refreshControl={refreshControl}
      renderItem={renderItem}
      showsVerticalScrollIndicator={false}
    />
  );

  return (
    <CollapsingChrome chrome={<TabChrome brand />} sheetStyle={hide.sheetStyle}>
      {/* Two columns: the weekend on the left, the activity beside it. The
          feed cards were drawn for a phone, so a phone-width column is where
          they read best, and the picks stay in view while the feed scrolls. */}
      {twoColumns ? (
        <TwoPane
          main={
            <ScrollView
              contentContainerStyle={{ paddingBottom: 24 }}
              refreshControl={refreshControl}
              showsVerticalScrollIndicator={false}
            >
              <WeekendSection isSignedIn={isSignedIn} />
            </ScrollView>
          }
          side={feedList}
          sideWidth={FEED_COLUMN_WIDTH}
        />
      ) : (
        feedList
      )}
    </CollapsingChrome>
  );
}

/** The feed column beside the weekend: its cards' phone width, and a little more. */
const FEED_COLUMN_WIDTH = 400;

/**
 * The weekend: the result just in, the picks card, who to follow and the live
 * order. Above the activity in one column, the left column in two. Memoised so
 * a feed page arriving or the clock ticking does not re-render the picks card
 * and its editors; each part holds its own subscriptions and re-renders itself
 * when its data changes.
 */
const WeekendSection = memo(function WeekendSection({
  isSignedIn,
}: {
  isSignedIn: boolean;
}) {
  return (
    <View>
      <RaceRecapCard className="mx-4 mt-3 mb-3" />
      {/* Signed in or not. A guest drafts on the device and the card shows
          the draft; it replaced a countdown-only hero that gave a visitor
          nothing to do until they had signed in. */}
      <PicksConnectedScreen />
      {/* Ranked by mutual followers and shared leagues, matching web's
          dashboard rail card — always visible for a signed-in player, not
          just over an empty feed, the way the old leaderboard-rank version
          here was. */}
      {isSignedIn ? <SuggestedFollowsSection /> : null}
      {/* Under the weekend, not above it. Leading the tab with lap times from
          a session in progress put them ahead of the picks the tab exists to
          take. */}
      <LiveClassificationCard />
    </View>
  );
});

/**
 * What a guest reads in place of a feed of their own: the weekend's news and,
 * over an empty feed, what an account gives them. Heads the activity column.
 */
const GuestSection = memo(function GuestSection({
  guestNewsRace,
  showSignedOutPanel,
}: {
  /** The weekend whose news a guest reads here; null signed in (the feed has it). */
  guestNewsRace: { slug: string; name: string } | null;
  showSignedOutPanel: boolean;
}) {
  return (
    <View>
      {guestNewsRace ? (
        <View className="pt-3">
          <GuestWeekendNews
            raceName={guestNewsRace.name}
            raceSlug={guestNewsRace.slug}
          />
        </View>
      ) : null}
      {/* No "Activity" heading over the list. The tab is Home, the rows below
          are plainly the activity, and the web feed dropped the same label. */}
      {showSignedOutPanel ? (
        <View className="px-4 pt-2">
          <SignedOutHomePanel />
        </View>
      ) : null}
    </View>
  );
});

/**
 * One block of the feed. Memoised on its block object: `reuseFeedGroups`
 * keeps that object while the block's events are unchanged, so only the rows
 * whose data moved re-render.
 */
const FeedRow = memo(function FeedRow({
  first,
  item,
  onOpen,
  session,
  split,
  viewerId,
  followedIds,
}: {
  first: boolean;
  followedIds: ReadonlySet<string> | undefined;
  item: FeedGroup<FeedEvent>;
  onOpen: (event: FeedEvent) => void;
  session: SessionHeader | undefined;
  split: boolean;
  viewerId: ConvexId<'users'> | undefined;
}) {
  const card =
    item.kind === 'standalone' ? (
      <FeedEventCard event={item.event} onPress={() => onOpen(item.event)} />
    ) : item.kind === 'news' ? (
      <NewsGroupCard events={item.events} />
    ) : item.kind === 'amendment' ? (
      <AmendmentGroupCard events={item.events} viewerId={viewerId} />
    ) : (
      <SessionGroupCard
        events={item.events}
        session={
          session ?? {
            raceName: item.events[0]?.raceName ?? 'Race',
            sessionType: item.events[0]?.sessionType ?? 'race',
            raceSlug: item.events[0]?.raceSlug,
            top5: [],
          }
        }
        followedIds={followedIds}
        viewerId={viewerId}
      />
    );
  // Joined, as on web's phone layout: no gap between blocks, and each block
  // after the first sits 1px up so its top hairline lands on the one above
  // instead of doubling it. Only a weekend break opens the sheet, with the
  // chequer 12px from each side.
  return (
    <View>
      {split ? <WeekendSplit className="mt-3 mb-3" /> : null}
      <View
        className={first && !split ? 'mt-3' : undefined}
        style={!first && !split ? { marginTop: -1 } : undefined}
      >
        {card}
      </View>
    </View>
  );
});

/**
 * A live page that keeps its last result while it re-subscribes.
 *
 * Chained cursors move whenever the page above changes, and a new
 * subscription answers `undefined` until it lands; without this every new
 * event at the top blanked the pages below it for a beat. Dropped once the
 * page is closed, so a reset does not resurrect it.
 */
function useHeldPage(page: FeedPage, open: boolean): FeedPage {
  const held = useRef<FeedPage>(undefined);
  // A synchronous render cache, like web's `useStickyValue`: an effect would
  // flash the empty state it exists to avoid.
  if (!open) {
    // oxlint-disable-next-line react/refs
    held.current = undefined;
    return undefined;
  }
  if (page !== undefined) {
    // oxlint-disable-next-line react/refs
    held.current = page;
  }
  // oxlint-disable-next-line react/refs
  return page ?? held.current;
}
