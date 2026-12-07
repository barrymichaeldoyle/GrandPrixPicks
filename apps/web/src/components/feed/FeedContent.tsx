import { api } from '@convex-generated/api';
import type { Id } from '@convex-generated/dataModel';
import type { FunctionReturnType } from 'convex/server';
import { Link } from '@tanstack/react-router';
import { useSeenOnce } from '@/hooks/useSeenOnce';
import { useStickyValue } from '@/hooks/useStickyValue';
import { useQuery } from '@/integrations/convex/query';
import { Gauge, Trophy } from 'lucide-react';
import { Fragment, type ReactNode, useEffect, useRef, useState } from 'react';

import { Avatar } from '@/components/Avatar';
import { Button } from '@/components/Button/Button';
import { FeedItem } from '@/components/FeedItem/FeedItem';
import { NewsGroup } from '@/components/FeedItem/NewsGroup';
import { captureAnalyticsEvent } from '@/lib/analytics';
import { feedNewsAnchorId, scrollToFeedNews } from '@/lib/feedNewsAnchor';
import { countFromOthers } from './followSuggestions';
import {
  compareFeedOrder,
  groupFeedEvents,
  weekendStarts,
} from './groupFeedEvents';
import { WeekendSplit } from './WeekendSplit';
import { AmendmentGroup } from '@/components/FeedItem/AmendmentGroup';
import { SessionGroup } from '@/components/FeedItem/SessionGroup';
import { FeedEmptyState } from '@/components/FeedItem/states';
import { InlineLoader } from '@/components/InlineLoader';
import { FollowButton } from '@/components/FollowButton';

type FeedPage = NonNullable<
  FunctionReturnType<typeof api.feed.getPersonalizedFeed>
>;

/**
 * The activity stream. Lived at `/feed` until that page was removed for
 * duplicating the dashboard's Activity section; it is a component rather than a
 * route now, and the dashboard is its only host.
 */
// Pre-allocate up to 5 pages of feed (5 x 40 = 200 events max)
const MAX_EXTRA_PAGES = 4;

/**
 * The stream's own rows bleed to the glass on a phone and sit flush under the
 * block above them. Its empty and loading states are inset cards instead, and
 * flush against a full-bleed neighbour they read as a frame dropped into the
 * gutter rather than as the next thing on the page. From `md` the centre
 * column's own gap already does this.
 */
function InsetBlock({ children }: { children: ReactNode }) {
  return <div className="max-md:mt-4">{children}</div>;
}

/**
 * The empty state that has something to do in it: a heading, and a list of
 * people to follow.
 *
 * The list is flush to the card's edges and divided by hairlines, rather than
 * a stack of bordered pills inside a padded box — that was a card of cards,
 * and the rows had three borders between a name and the edge of the screen.
 */
function FollowSuggestions({
  title,
  message,
  listLabel,
  children,
  footer,
  offer,
}: {
  title: string;
  message: string;
  /** Names the list when it is not the same thing as the heading. */
  listLabel?: string;
  children: ReactNode;
  footer?: ReactNode;
  /**
   * Analytics: which offer this is, reported once when it is on screen
   * (`follow_offer_viewed`). `surface` matches the `source` its Follow
   * buttons send with `user_followed`, so the two divide.
   */
  offer: {
    surface: 'feed_stream' | 'feed_empty_state';
    kind: 'league' | 'nearby' | 'top';
    offered: number;
  };
}) {
  const seenRef = useSeenOnce(() => {
    captureAnalyticsEvent('follow_offer_viewed', offer);
  });
  return (
    <InsetBlock>
      <section
        ref={seenRef}
        className="overflow-hidden rounded-sm border border-border bg-surface"
      >
        <div className="px-4 py-4 sm:px-5">
          <h2 className="text-base font-semibold text-text">{title}</h2>
          <p className="mt-1 text-sm text-text-muted">{message}</p>
        </div>
        {listLabel ? (
          <p className="border-t border-border px-4 pt-3 text-xs font-medium text-text-muted sm:px-5">
            {listLabel}
          </p>
        ) : null}
        <ul
          className={`divide-y divide-border ${listLabel ? 'mt-1' : 'border-t border-border'}`}
        >
          {children}
        </ul>
        {footer ? (
          <div className="border-t border-border px-4 py-3 sm:px-5">
            {footer}
          </div>
        ) : null}
      </section>
    </InsetBlock>
  );
}

type SuggestionRowProps = {
  userId: Id<'users'>;
  username: string;
  name: string;
  avatarUrl?: string | null;
  meta: string;
  /** Analytics: which surface the follow came from. */
  source?: string;
};

type FollowOffer = {
  kind: 'nearby' | 'top';
  listLabel: string;
  rows: SuggestionRowProps[];
};

/**
 * Who to offer a player who follows nobody. The board around them first; the
 * top of the board only before they have a rank of their own (no scored
 * session yet), when "near you" has nothing to point at. `null` until both
 * queries have answered, so the pin below does not settle on a half answer.
 */
function toFollowRows(
  nearYou: FunctionReturnType<typeof api.follows.getPlayersNearYou> | undefined,
  topPlayers:
    | FunctionReturnType<
        typeof api.leaderboards.getCombinedSeasonLeaderboard
      >['entries']
    | undefined,
): FollowOffer | null {
  if (nearYou === undefined || topPlayers === undefined) {
    return null;
  }
  if (nearYou.length > 0) {
    return {
      kind: 'nearby',
      listLabel: 'Near you on the season board',
      rows: nearYou.map((p) => ({
        userId: p._id,
        username: p.username,
        name: p.displayName,
        avatarUrl: p.avatarUrl,
        meta: `P${p.rank} · ${p.points.toLocaleString()} pts`,
      })),
    };
  }
  return {
    kind: 'top',
    listLabel: 'Top players this season',
    rows: topPlayers
      .filter((p) => !p.isViewer)
      .slice(0, 5)
      .map((p) => ({
        userId: p.userId,
        username: p.username,
        name: p.username,
        avatarUrl: p.avatarUrl,
        meta: `P${p.rank} · ${p.points.toLocaleString()} pts`,
      })),
  };
}

/** One person to follow: who they are, why they are here, and the button. */
function SuggestionRow({
  userId,
  username,
  name,
  avatarUrl,
  meta,
  source = 'feed_empty_state',
}: SuggestionRowProps) {
  const profile = {
    to: '/p/$username',
    params: { username },
    search: { from: undefined, fromLabel: undefined },
  } as const;
  return (
    <li className="flex items-center gap-3 px-4 py-2.5 sm:px-5">
      {/* The name beside it is the same link; this one is for pointers. */}
      <Link {...profile} className="shrink-0" tabIndex={-1} aria-hidden="true">
        <Avatar avatarUrl={avatarUrl} username={username} size="sm" />
      </Link>
      <div className="min-w-0 flex-1">
        <Link
          {...profile}
          className="block truncate text-sm font-semibold text-text hover:text-accent"
        >
          {name}
        </Link>
        <p className="truncate text-xs text-text-muted">{meta}</p>
      </div>
      <FollowButton followeeId={userId} source={source} />
    </li>
  );
}

type InterleavedBlock = {
  /**
   * The group to sit under, from `sessionGroupKey` so the format is not
   * spelled out twice.
   *
   * A list means "the first of these that is actually in the stream", which is
   * how the practice block finds the weekend's most recent session without
   * consulting a clock: the feed is newest first, so the caller passes the
   * weekend's sessions in reverse order and the latest one with any activity
   * wins.
   */
  afterSessionKey: string | readonly string[];
  node: ReactNode;
};

/** Stable identity for a block, whichever slot it ends up in. */
function blockKey(block: InterleavedBlock): string {
  return typeof block.afterSessionKey === 'string'
    ? block.afterSessionKey
    : (block.afterSessionKey[0] ?? '');
}

export function FeedContent({
  initialPage,
  interleaved = null,
  gridRaceSlug = null,
}: {
  /**
   * The top of the feed as the server read it, so the section renders with rows
   * instead of a spinner. A truncated slice of the real first page (see
   * `home.getDashboardPageData`), replaced by the live query as soon as it
   * answers. Absent whenever the server could not read as the viewer.
   */
  initialPage?: FeedPage | null;
  /**
   * Blocks to render inside the stream rather than after it, each directly
   * under one session's group.
   *
   * Two of them today, and both are cases where a page position is really a
   * position in this stream: the picks card under the race that just ran
   * during the results-first window, and the practice block under the session
   * that has since locked, where lap times from before the grid was set
   * belong beside the picks made against it.
   *
   * Each is rendered exactly once. A block whose group is not in the loaded
   * pages leads the stream rather than sitting under Load more: that button
   * means "there is more of this list", not "the thing you came for is down
   * here".
   */
  interleaved?: InterleavedBlock[] | null;
  /**
   * The race whose starting grid the page already shows above this stream
   * (`DashboardStartingGridCard`). Its grid news cards are left out here, the
   * same way practice is: one grid on the page, not the same 22 rows twice.
   */
  gridRaceSlug?: string | null;
} = {}) {
  // How many pages past the first are open. Each one starts where the page
  // above it ends *now*: the cursors used to be copied once when a page was
  // opened, so a new event at the top pushed page one's last event past page
  // two's frozen start, and it showed on neither until a reload.
  const [extraPageCount, setExtraPageCount] = useState(0);

  // `!== undefined` rather than `??`: null is this query's real answer for a
  // signed-out viewer, and only "has not answered yet" should fall back.
  const livePage0 = useQuery(api.feed.getPersonalizedFeed, {});
  const page0 = livePage0 !== undefined ? livePage0 : initialPage;
  // Sticky, so a page re-subscribing under its moved cursor keeps showing
  // its last result instead of blanking for a beat.
  const page1 = useStickyValue(
    useQuery(
      api.feed.getPersonalizedFeed,
      extraPageCount >= 1 && page0?.nextCursor
        ? { paginationCursor: page0.nextCursor }
        : 'skip',
    ),
  );
  const page2 = useStickyValue(
    useQuery(
      api.feed.getPersonalizedFeed,
      extraPageCount >= 2 && page1?.nextCursor
        ? { paginationCursor: page1.nextCursor }
        : 'skip',
    ),
  );
  const page3 = useStickyValue(
    useQuery(
      api.feed.getPersonalizedFeed,
      extraPageCount >= 3 && page2?.nextCursor
        ? { paginationCursor: page2.nextCursor }
        : 'skip',
    ),
  );
  const page4 = useStickyValue(
    useQuery(
      api.feed.getPersonalizedFeed,
      extraPageCount >= 4 && page3?.nextCursor
        ? { paginationCursor: page3.nextCursor }
        : 'skip',
    ),
  );
  const me = useQuery(api.users.me, {});
  const followedIds = useQuery(api.follows.getViewerFollowedIds, {});
  const myLeagues = useQuery(api.leagues.getMyLeagues);
  const suggestedLeagueMembers = useQuery(
    api.follows.getSuggestedLeagueMembersToFollow,
    { limit: 3 },
  );
  const topPlayersForFollow = useQuery(
    api.leaderboards.getCombinedSeasonLeaderboard,
    { limit: 6 },
  );
  const nearYou = useQuery(api.follows.getPlayersNearYou, { limit: 5 });

  /*
   * The people offered to a player who follows nobody: the rows either side
   * of them on the season board, or the top of it before they have a rank.
   *
   * Pinned on first answer for the life of the mount. The query drops anyone
   * just followed and pulls the next person in behind them, and a list that
   * refills under the thumb is how you give someone follow fatigue in three
   * taps. Fresh names arrive on the next visit.
   */
  const liveToFollow = toFollowRows(nearYou, topPlayersForFollow?.entries);
  const [pinnedToFollow, setPinnedToFollow] = useState<FollowOffer | null>(
    null,
  );
  if (pinnedToFollow === null && liveToFollow !== null) {
    // Guarded render-time state adjustment, as `SuggestedFollowsCard` does.
    setPinnedToFollow(liveToFollow);
  }
  const toFollow = pinnedToFollow ?? liveToFollow;

  const allPageData = [page0, page1, page2, page3, page4];
  const activePagesCount = 1 + extraPageCount;
  const activePages = allPageData.slice(0, activePagesCount);
  const isLoadingMore =
    activePagesCount > 1 && activePages.some((p) => p === undefined);

  // `undefined` is Convex still loading; `null` is "no viewer" — the feed is
  // viewer-scoped, so a signed-out client gets null on every page.
  const loadedPages = activePages.filter(
    (p): p is NonNullable<typeof p> => p !== undefined && p !== null,
  );
  const lastLoadedPage = loadedPages.at(-1);

  const hasMore =
    (lastLoadedPage?.hasMore ?? false) && activePagesCount <= MAX_EXTRA_PAGES;

  /*
   * What the stream holds for this player, for the two events below. Read
   * from the live first page, never the server's seed: the seed is a
   * truncated slice, and its counts would understate the feed.
   *
   * `from_others` is the number that matters. A player who follows nobody
   * gets their own scores and the site's news, so the stream can be full and
   * still have no other person in it.
   */
  const feedEventCount = livePage0?.events.length;
  const feedFromOthers =
    livePage0 && me ? countFromOthers(livePage0.events, me._id) : undefined;
  // For the Follow button on the rows of players the stream added on its own.
  const followedIdSet = followedIds ? new Set<string>(followedIds) : undefined;
  const followingCount = followedIds?.length;

  /*
   * `feed_loaded` is the stream arriving, which on the dashboard is every
   * visit. `feed_viewed` is the stream on screen: on a phone it starts below
   * the picks card, and the median dashboard visit there never scrolled
   * (December 2026), so only this one says anyone looked.
   */
  const [feedSeen, setFeedSeen] = useState(false);
  const feedSeenRef = useSeenOnce(() => setFeedSeen(true));
  const feedLoadedSent = useRef(false);
  const feedViewedSent = useRef(false);
  useEffect(() => {
    if (
      feedEventCount === undefined ||
      feedFromOthers === undefined ||
      followingCount === undefined
    ) {
      return;
    }
    const properties = {
      events: feedEventCount,
      from_others: feedFromOthers,
      following: followingCount,
    };
    if (!feedLoadedSent.current) {
      feedLoadedSent.current = true;
      captureAnalyticsEvent('feed_loaded', properties);
    }
    if (feedSeen && !feedViewedSent.current) {
      feedViewedSent.current = true;
      captureAnalyticsEvent('feed_viewed', properties);
    }
  }, [feedEventCount, feedFromOthers, followingCount, feedSeen]);

  function handleLoadMore() {
    if (!lastLoadedPage?.nextCursor) {
      return;
    }
    captureAnalyticsEvent('feed_paginated', { page: activePagesCount + 1 });
    setExtraPageCount((count) => Math.min(MAX_EXTRA_PAGES, count + 1));
  }

  /**
   * Every return below goes through this, so the interleaved blocks reach the
   * page on the empty and loading paths too — never twice, and never not at
   * all. The group branch passes the keys it has already rendered.
   */
  function withInterleaved(body: ReactNode, placed: Set<string> = new Set()) {
    return (
      <>
        {(interleaved ?? [])
          .filter((block) => !placed.has(blockKey(block)))
          .map((block) => (
            <Fragment key={blockKey(block)}>{block.node}</Fragment>
          ))}
        {/* The stream itself, apart from the blocks slotted around it: what
            `feed_viewed` watches. A plain wrapper, so the body is still one
            child of the column. */}
        <div ref={feedSeenRef}>{body}</div>
      </>
    );
  }

  if (page0 === undefined) {
    // One spinner, not four row skeletons. The rows that land here vary in
    // height and content, so the skeletons never stood in for anything in
    // particular: they just made the section flicker on every reload.
    return withInterleaved(
      <InsetBlock>
        <InlineLoader label="Loading activity" />
      </InsetBlock>,
    );
  }

  // Keep the merged feed in feed order (weekend, then time) even while
  // reactive pages refresh, and avoid briefly rendering the boundary event
  // twice across adjacent pages.
  const mergedEvents = Array.from(
    new Map(
      loadedPages.flatMap((p) => p.events).map((event) => [event._id, event]),
    ).values(),
  ).sort(compareFeedOrder);
  const allSessions = Object.assign({}, ...loadedPages.map((p) => p.sessions));

  if (mergedEvents.length === 0) {
    if (
      followedIds === undefined ||
      myLeagues === undefined ||
      suggestedLeagueMembers === undefined
    ) {
      return withInterleaved(
        <InsetBlock>
          <FeedEmptyState
            icon={Gauge}
            title="Setting up your feed"
            message="Finding players and leagues to show here."
          />
        </InsetBlock>,
      );
    }

    const hasLeagues = (myLeagues?.length ?? 0) > 0;
    const hasSuggestions = (suggestedLeagueMembers?.length ?? 0) > 0;
    const followsNobody = (followedIds?.length ?? 0) === 0;

    // The rail's "Players to follow" card is this same query, so it stands
    // down whenever this branch renders. Both sides read `useFeedOffersFollows`
    // rather than this component reporting upwards; keep them in step.
    if (hasSuggestions && suggestedLeagueMembers) {
      return withInterleaved(
        <FollowSuggestions
          title="Start with people in your leagues"
          message="Follow a few league-mates to see their scores and activity here."
          offer={{
            surface: 'feed_empty_state',
            kind: 'league',
            offered: suggestedLeagueMembers.length,
          }}
        >
          {suggestedLeagueMembers.map((user) => (
            <SuggestionRow
              key={user._id}
              userId={user._id}
              username={user.username}
              name={user.displayName}
              avatarUrl={user.avatarUrl}
              meta={
                user.sharedLeagueNames.length > 0
                  ? `In ${user.sharedLeagueNames.join(' and ')}`
                  : `${user.sharedLeagueCount} shared leagues`
              }
            />
          ))}
        </FollowSuggestions>,
      );
    }

    if (followsNobody) {
      const title = hasLeagues
        ? 'You are not following anyone yet'
        : 'Find players to follow';
      const message = hasLeagues
        ? 'Follow players to see their scores and activity here.'
        : 'Follow players to see their picks and results here.';
      const leaderboardLink = (
        <Button asChild variant="secondary" size="md" leftIcon={Trophy}>
          <Link to="/leaderboard">See full leaderboard</Link>
        </Button>
      );

      if (toFollow === null || toFollow.rows.length === 0) {
        return withInterleaved(
          <InsetBlock>
            <FeedEmptyState icon={Gauge} title={title} message={message}>
              <div className="flex justify-center">{leaderboardLink}</div>
            </FeedEmptyState>
          </InsetBlock>,
        );
      }

      return withInterleaved(
        <FollowSuggestions
          title={title}
          message={message}
          listLabel={toFollow.listLabel}
          footer={leaderboardLink}
          offer={{
            surface: 'feed_empty_state',
            kind: toFollow.kind,
            offered: toFollow.rows.length,
          }}
        >
          {toFollow.rows.map((row) => (
            <SuggestionRow key={row.userId} {...row} />
          ))}
        </FollowSuggestions>,
      );
    }

    return withInterleaved(
      <InsetBlock>
        <FeedEmptyState
          icon={Gauge}
          title="No recent activity yet"
          message="The players and leagues in your feed have not posted any new scores yet."
        />
      </InsetBlock>,
    );
  }

  // Practice already has a home: PracticeHighlights, above this stream.
  // The feed card is a different component (race-named heading, a padded
  // list, "View full results") and stacking it under the highlights card
  // was the same FP1 classification twice, in two vibes.
  // The same goes for this weekend's grid, which has its own card above.
  const allEvents = mergedEvents.filter(
    (event) =>
      event.type !== 'practice_published' &&
      !(
        event.type === 'race_news' &&
        gridRaceSlug !== null &&
        event.raceSlug === gridRaceSlug &&
        (event.newsStartingGrid?.length ?? 0) > 0
      ),
  );
  const groups = groupFeedEvents(allEvents);

  // Every news card currently on the page, keyed by its own `newsKey`, so a
  // grid row published in one news run can link to a story sitting in
  // another: news groups by adjacency (see `feedGroups.ts`), so the card that
  // explains a penalty is often not in the same run as the grid that shows it.
  const newsCardsByKey = new Map(
    allEvents.flatMap((event) =>
      event.type === 'race_news' && event.newsKey
        ? [[event.newsKey, event.newsHeadline ?? ''] as const]
        : [],
    ),
  );
  function feedNewsLink(newsKey: string) {
    const headline = newsCardsByKey.get(newsKey);
    return headline !== undefined
      ? { href: `#${feedNewsAnchorId(newsKey)}`, headline }
      : undefined;
  }

  // Every card a grid row links to, from every grid in the loaded pages
  // including the current weekend's (filtered out above, but its rows still
  // link here). Those cards stay open and out of `NewsGroup`'s fold.
  const pinnedNewsKeys = new Set(
    mergedEvents.flatMap(
      (event) =>
        event.newsStartingGrid?.flatMap((row) => row.newsKey ?? []) ?? [],
    ),
  );

  // Only the blocks whose group is actually here. The rest lead the stream:
  // under Load more was a position nobody opening the page for their next
  // pick would look.
  const loadedKeys = new Set(
    groups.flatMap((group) => (group.kind === 'session' ? [group.key] : [])),
  );
  const slotted = new Map<string, ReactNode>();
  const placed = new Set<string>();
  for (const block of interleaved ?? []) {
    const candidates =
      typeof block.afterSessionKey === 'string'
        ? [block.afterSessionKey]
        : block.afterSessionKey;
    // Not into a slot another block already holds: two cards under one group
    // is a stack the caller did not ask for.
    const key = candidates.find(
      (candidate) => loadedKeys.has(candidate) && !slotted.has(candidate),
    );
    if (key !== undefined) {
      slotted.set(key, block.node);
      placed.add(blockKey(block));
    }
  }

  const startsWeekend = weekendStarts(groups);

  /*
   * A player who follows nobody normally still has other people in their
   * stream: the backend tops it up with the players around them on the season
   * board, and those rows carry their own Follow button (`SessionGroup`).
   * This block is for when that found nobody, and the stream is their own
   * results and the site's news. It sits under the first group, where the eye
   * lands after the headline result. The offer used to live only in the empty
   * state, so it vanished the moment their first session scored: 26 of 43
   * scored players had never seen it (November 2026).
   */
  const followsNobodyBlock =
    (followedIds?.length ?? 0) === 0 &&
    followedIds !== undefined &&
    me != null &&
    countFromOthers(mergedEvents, me._id) === 0 &&
    toFollow !== null &&
    toFollow.rows.length > 0 ? (
      <FollowSuggestions
        title={
          toFollow.kind === 'nearby' ? 'Players near you' : 'Players to follow'
        }
        message="Follow players to see their picks and results here."
        listLabel={toFollow.listLabel}
        offer={{
          surface: 'feed_stream',
          kind: toFollow.kind,
          offered: toFollow.rows.length,
        }}
      >
        {toFollow.rows.map((row) => (
          <SuggestionRow key={row.userId} {...row} source="feed_stream" />
        ))}
      </FollowSuggestions>
    ) : null;

  return withInterleaved(
    <div className="space-y-0 md:space-y-4">
      {groups.map((group, index) => {
        const split = startsWeekend[index] ? <WeekendSplit /> : null;
        const afterFirst = index === 0 ? followsNobodyBlock : null;

        if (group.kind === 'standalone') {
          return (
            <Fragment key={group.event._id}>
              {split}
              <FeedItem event={group.event} />
              {afterFirst}
            </Fragment>
          );
        }
        if (group.kind === 'news') {
          return (
            <Fragment key={group.events[0]!._id}>
              {split}
              <NewsGroup
                events={group.events}
                newsLink={feedNewsLink}
                onNoteSelect={scrollToFeedNews}
                pinnedNewsKeys={pinnedNewsKeys}
              />
              {afterFirst}
            </Fragment>
          );
        }
        if (group.kind === 'amendment') {
          return (
            <Fragment key={`${group.key}_amended`}>
              {split}
              <AmendmentGroup events={group.events} viewerId={me?._id} />
              {afterFirst}
            </Fragment>
          );
        }
        const session = allSessions[group.key];
        return (
          <Fragment key={group.key}>
            {split}
            <SessionGroup
              session={session}
              events={group.events}
              viewerId={me?._id}
              followedIds={followedIdSet}
            />
            {slotted.get(group.key) ?? null}
            {afterFirst}
          </Fragment>
        );
      })}
      {isLoadingMore && (
        <InlineLoader label="Loading more activity" className="py-6" />
      )}
      {hasMore && !isLoadingMore && (
        <div className="flex justify-center pt-2">
          <Button variant="secondary" size="md" onClick={handleLoadMore}>
            Load more
          </Button>
        </div>
      )}
    </div>,
    placed,
  );
}
