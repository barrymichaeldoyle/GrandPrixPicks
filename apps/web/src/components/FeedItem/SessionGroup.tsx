import { api } from '@convex-generated/api';
import { RaceVideoLinks } from '@/components/RaceVideoLinks';
import type { Id } from '@convex-generated/dataModel';
import { useQuery } from '@/integrations/convex/query';
import { CodePlate } from '../night/CodePlate';
import { FollowButton } from '../FollowButton';
import { useEffect, useRef, useState } from 'react';
import { useConstructorOrder } from '@/hooks/useConstructorOrder';
import { PlayerMark } from './PlayerMark';
import { RaceBlockHeader } from './RaceBlockHeader';
import { EmptySlot, PickSlot, ResultSlot } from './PickSlot';
import type { FeedEvent, SessionHeader } from './types';
import { useReorderFlip } from '../feed/useReorderFlip';
import { FeedItem } from './FeedItem';
import { H2HPicksDialog } from './H2HPicksDialog';
import { UserLink } from './UserLink';
import {
  type LiveBoard,
  type LivePlayer,
  liveSessionType,
  rankLiveGroup,
} from '../feed/liveSessionBoard';
import { SESSION_LABELS, eventTotalPoints } from './helpers';

/**
 * No `overflow-hidden` on this wrapper: the session header is sticky, and a
 * clipping ancestor would pin it inside the panel instead of under the nav.
 */
const SESSION_GROUP_SHELL = 'night-panel';

/*
 * The five slots are one grid, shared by the result row in the header and by
 * every player row below it. Same columns, same padding, so a pick sits
 * directly under the position it was aiming at and the sticky header doubles as
 * a column key while you scroll the players.
 */
const SLOT_GRID = 'grid w-full max-w-[26rem] grid-cols-5 gap-1.5';

/* No "Result" eyebrow here: the session line above already says "Race Result",
   and repeating it costs a row of height in a header that has to stay short
   enough to sit on screen while you scroll the players under it. */
function ResultRow({ top5 }: { top5: SessionHeader['top5'] }) {
  /* Inert for a published result, which never reorders; the point of it is a
     running order, where a driver moving from P4 to P2 should be seen crossing
     the two cells rather than appearing in one. */
  const slotsRef = useReorderFlip<HTMLDivElement>();

  return (
    <div className="mt-3 space-y-1">
      <div className={SLOT_GRID}>
        {top5.map((_, i) => (
          <span
            key={i}
            className="text-center text-sm leading-none font-black text-text-soft"
          >
            {i + 1}
          </span>
        ))}
      </div>
      <div className={SLOT_GRID} ref={slotsRef}>
        {top5.map((driver, i) => (
          <div key={driver.code} data-flip-key={driver.code}>
            <ResultSlot
              code={driver.code}
              team={driver.team}
              displayName={driver.displayName}
              position={i + 1}
            />
          </div>
        ))}
      </div>
    </div>
  );
}

/** Teammate duels, winners only: reading a code here means they beat the other car. */
function H2HWinnersRow({ h2h }: { h2h: NonNullable<SessionHeader['h2h']> }) {
  return (
    <div className="flex flex-wrap items-center gap-1">
      <span className="mr-1 text-sm font-bold text-text-soft">
        Beat their team-mate
      </span>
      {h2h.map((duel) => (
        <span
          // Not `duel.team`: lineups are round-scoped, so one team can hold
          // more than one pairing, and a team name is not unique among
          // siblings. React silently reuses and drops nodes on a duplicate
          // key, which showed up here as the wrong driver in a duel chip.
          // Mobile's SessionGroupCard already keys on the pairing.
          key={`${duel.team}-${duel.winner.code}-${duel.loser.code}`}
          title={`${duel.winner.displayName} beat ${duel.loser.displayName} (${duel.team})`}
          className="inline-flex"
        >
          <CodePlate
            code={duel.winner.code}
            team={duel.winner.team}
            size="sm"
          />
        </span>
      ))}
    </div>
  );
}

function SessionLeaderboardRow({
  event,
  isViewer,
  isLast,
  live,
  isFollowing,
}: {
  event: FeedEvent;
  isViewer: boolean;
  isLast: boolean;
  /**
   * Whether the viewer follows this row's player. `undefined` where the host
   * does not offer follows (a league's feed, a single event's page).
   *
   * The personalized feed is topped up with players the viewer does not
   * follow (`getPersonalizedFeedUserIds`), and this is how one of them
   * becomes a fixture: the button is on the row whose picks made the case.
   */
  isFollowing?: boolean;
  /**
   * This player's score against the running order, when the session is still
   * out on track. It stands in for the published numbers the row normally
   * reads off the event, which do not exist yet: the same layout, sourced from
   * the live snapshot instead of the result.
   */
  live?: LivePlayer;
}) {
  const [h2hOpen, setH2hOpen] = useState(false);
  // Latched for the life of the row. The button has to outlive the follow it
  // causes: dropped the moment `isFollowing` turned true, it vanished from
  // under the thumb, which reads as the tap doing something else.
  const [offersFollow, setOffersFollow] = useState(false);
  if (!offersFollow && !isViewer && isFollowing === false) {
    setOffersFollow(true);
  }
  // Subscribed here rather than inside the dialog: the order has to be in hand
  // before the dialog opens, or its placeholder rows sort by last season and
  // reshuffle when the picks land.
  const teamOrder = useConstructorOrder();
  const total = live ? live.total : eventTotalPoints(event);

  const picks = [...(live?.picks ?? event.picks ?? [])].sort(
    (a, b) => a.predictedPosition - b.predictedPosition,
  );

  return (
    <>
      <div
        data-flip-key={event._id}
        className={`space-y-1.5 border-t border-ink px-3 py-2.5 sm:px-4 ${
          isLast ? 'rounded-b-[1.25rem]' : ''
        } ${isViewer ? 'night-you' : 'bg-panel-deep'}`}
      >
        {/* Identity line. No "You" chip (the highlighted row says it) and no
            rank number: the rows are already in points order, and a numbered
            column here competes with the leaderboard, which is where a
            standing is a fact rather than a by-product of sorting. */}
        <div className="flex items-center gap-2">
          <PlayerMark event={event} />
          <div className="min-w-0 flex-1">
            <p className="flex min-w-0 items-baseline gap-x-1.5 text-base leading-6">
              {/* One line, cut with an ellipsis. The padding keeps the link's
                24px hit area inside the clip. The handle shrinks away first,
                so the name keeps what room there is. */}
              <span className="-my-1 min-w-0 truncate py-1">
                <UserLink
                  username={event.username}
                  displayName={event.displayName}
                />
              </span>
              {event.username && (
                <span className="hidden shrink-[99] truncate text-xs text-text-muted sm:inline">
                  @{event.username}
                </span>
              )}
            </p>
            {(live ?? event.h2hScore) && event.raceId && event.sessionType && (
              <button
                type="button"
                className="mt-0.5 inline-flex min-h-6 items-center text-sm leading-tight font-bold text-text-soft underline decoration-2 underline-offset-2 hover:text-text"
                onClick={() => setH2hOpen(true)}
              >
                {/* Live has no denominator: duels are only settled as the cars
                  cross the line, so "3/11" would read as eight lost duels when
                  eight of them are still being raced. */}
                {live
                  ? `Team-mates +${live.h2hPoints}`
                  : `Team-mates ${event.h2hScore?.correctPicks}/${event.h2hScore?.totalPicks}`}
              </button>
            )}
          </div>
          {offersFollow && event.userId ? (
            <FollowButton
              followeeId={event.userId}
              isFollowing={isFollowing}
              source="feed_row"
              quiet
            />
          ) : null}
          <span className="min-w-12 shrink-0 text-right text-2xl leading-none font-black text-accent tabular-nums">
            +{total}
          </span>
        </div>

        {/* Picks, one per finishing slot, banded with their score colour. */}
        <div className={SLOT_GRID}>
          {Array.from({ length: 5 }, (_, i) => {
            const pick = picks[i];
            return pick ? (
              <PickSlot
                key={pick.predictedPosition}
                code={pick.code}
                team={pick.team}
                displayName={pick.displayName}
                points={pick.points}
                predictedPosition={pick.predictedPosition}
              />
            ) : (
              <EmptySlot key={`empty-${i}`} />
            );
          })}
        </div>
      </div>

      {h2hOpen && event.raceId && event.sessionType && event.userId && (
        <H2HPicksDialog
          userId={event.userId}
          raceId={event.raceId}
          sessionType={
            event.sessionType as 'quali' | 'sprint_quali' | 'sprint' | 'race'
          }
          displayName={event.displayName ?? event.username ?? 'A player'}
          teamOrder={teamOrder}
          onClose={() => setH2hOpen(false)}
        />
      )}
    </>
  );
}

// Scored sessions render as a ranked mini-leaderboard; a session still out on
// track renders as the same board against the running order; anything else
// falls back to the standard stacked rows.

export function SessionGroup({
  session,
  events,
  viewerId,
  followedIds,
}: {
  session: SessionHeader;
  events: FeedEvent[];
  viewerId?: Id<'users'>;
  /**
   * Everyone the viewer follows, when this host offers follows on its rows.
   * See `SessionLeaderboardRow`'s `isFollowing`.
   */
  followedIds?: ReadonlySet<string>;
}) {
  function followStateFor(event: FeedEvent) {
    return followedIds && event.userId
      ? followedIds.has(event.userId)
      : undefined;
  }

  const isScored =
    session.top5.length > 0 &&
    events.every(
      (e) =>
        (e.type === 'score_published' || e.type === 'results_amended') &&
        e.points !== undefined,
    );
  const videoKind =
    session.sessionType === 'quali' ||
    session.sessionType === 'sprint_quali' ||
    session.sessionType === 'sprint' ||
    session.sessionType === 'race'
      ? session.sessionType
      : null;

  /*
   * Every player the group is about, so the board comes back scored for all of
   * them in one read rather than a subscription per row. Sorted so the args are
   * stable across renders — the feed's own order is by recency and shuffles as
   * events arrive, and an unstable arg here is a new cache key each time.
   */
  const raceId = events.find((event) => event.raceId)?.raceId;
  const sessionType = liveSessionType(
    events.find((event) => event.sessionType)?.sessionType,
  );
  const userIds = [
    ...new Set(events.flatMap((event) => (event.userId ? [event.userId] : []))),
  ].sort();
  const liveBoard = useQuery(
    api.liveScoring.getLiveSessionBoard,
    !isScored && raceId && sessionType && userIds.length > 0
      ? { raceId, sessionType, userIds }
      : 'skip',
  ) as LiveBoard | null | undefined;

  /* The board re-ranks on every snapshot, and the rows are the same players
     each time: a re-sort should look like the places changing hands, which is
     the only thing that did change. */
  const liveRowsRef = useReorderFlip<HTMLDivElement>();

  const sessionWithTime = {
    ...session,
    // Feed events arrive newest-first, so the group should inherit its newest
    // activity rather than the oldest row at the bottom of the group.
    createdAt: events[0]?.createdAt,
  };

  if (!isScored) {
    const live = rankLiveGroup(events, liveBoard);

    if (live) {
      return (
        <div className={SESSION_GROUP_SHELL}>
          <SessionSeparator
            session={{
              ...sessionWithTime,
              top5: liveBoard!.top5.map((driver) => ({
                ...driver,
                team: driver.team ?? undefined,
              })),
              // No live duel band. The header's winners row is a settled
              // statement about eleven pairs, and a car ahead on lap 30 has
              // not won anything; each player's own duels are one tap away on
              // their row instead.
              h2h: undefined,
            }}
            grouped
            live
          />
          <div ref={liveRowsRef}>
            {live.events.map((event) => (
              <SessionLeaderboardRow
                key={event._id}
                event={event}
                live={live.playerFor(event)}
                isViewer={!!viewerId && event.userId === viewerId}
                isLast={false}
                isFollowing={followStateFor(event)}
              />
            ))}
          </div>
          {/* The same sentence the race
              page's live board carries, for the same reason: every number
              above this line moves, and a position read as a result is the
              one misreading to rule out. */}
          <p className="border-t border-ink px-3 py-3 text-sm text-text-muted sm:px-4">
            The order can still change
          </p>
        </div>
      );
    }

    return (
      <div className={SESSION_GROUP_SHELL}>
        <SessionSeparator session={sessionWithTime} grouped pending />
        {events.map((event) => (
          <FeedItem key={event._id} event={event} grouped />
        ))}
      </div>
    );
  }

  // Best total (Top 5 + H2H) first. The order is the whole statement; the
  // positions themselves belong to the leaderboard, not to a feed card.
  const ranked = [...events].sort(
    (a, b) => eventTotalPoints(b) - eventTotalPoints(a),
  );

  return (
    <div className={SESSION_GROUP_SHELL}>
      <SessionSeparator session={sessionWithTime} grouped />
      {session.raceSlug && videoKind ? (
        <div className="border-t border-ink px-3 sm:px-4">
          <RaceVideoLinks raceSlug={session.raceSlug} kind={videoKind} />
        </div>
      ) : null}
      {ranked.map((event, i) => (
        <SessionLeaderboardRow
          key={event._id}
          event={event}
          isViewer={!!viewerId && event.userId === viewerId}
          isLast={i === ranked.length - 1}
          isFollowing={followStateFor(event)}
        />
      ))}
    </div>
  );
}

function SessionSeparator({
  session,
  grouped,
  pending = false,
  live = false,
}: {
  session: SessionHeader;
  grouped?: boolean;
  pending?: boolean;
  /** The five in `session.top5` are the running order, not the result. */
  live?: boolean;
}) {
  const label = SESSION_LABELS[session.sessionType] ?? session.sessionType;
  const hasResult = session.top5.length > 0;

  const sentinelRef = useRef<HTMLDivElement>(null);
  const [isStuck, setIsStuck] = useState(false);

  useEffect(() => {
    if (!grouped) {
      return;
    }
    const el = sentinelRef.current;
    if (!el) {
      return;
    }
    // The panel pins under the site nav, so it is "stuck" once the sentinel
    // has passed behind the nav — not once it leaves the viewport.
    const navHeight =
      Number.parseFloat(
        getComputedStyle(document.documentElement).getPropertyValue(
          '--nav-height',
        ),
      ) || 0;
    const observer = new IntersectionObserver(
      ([entry]) =>
        // Not when it is still below the fold, which is also out of view.
        setIsStuck(
          !entry.isIntersecting && entry.boundingClientRect.top < navHeight,
        ),
      { rootMargin: `-${navHeight}px 0px 0px 0px` },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [grouped]);

  /*
   * The duel winners sit under the pinned panel rather than in it. With them
   * inside, the header pinned at 166px on a phone, under a 64px nav and above
   * the tab bar, and about half a player row was left to scroll. The result
   * row is the column key the rows below read against; the duels are a
   * statement about the weekend, read once, so they scroll away like a row.
   */
  const h2h = hasResult && session.h2h && session.h2h.length > 0;

  return (
    <>
      {grouped && (
        <div ref={sentinelRef} className="-mb-px h-px" aria-hidden="true" />
      )}
      <div
        className={[
          'bg-panel-deep',
          // Pinned below the site nav: at top-0 the flag/race row slid under
          // the (z-50) header and only the result band stayed visible.
          grouped ? 'sticky top-(--nav-height) z-10' : '',
          grouped && isStuck ? 'border-b border-ink' : 'rounded-t-[1.25rem]',
        ].join(' ')}
      >
        <RaceBlockHeader
          raceName={session.raceName}
          raceSlug={session.raceSlug}
          // "As it stands", not "result": these five are the order on track
          // this second, and the same five cells directly above everyone's
          // picks is exactly where that could be misread.
          label={
            live
              ? `${label} as it stands`
              : hasResult
                ? `${label} result`
                : label
          }
          createdAt={session.createdAt}
          status={
            live ? (
              <span className="inline-flex items-center gap-1.5 font-black">
                <span
                  className="size-2.5 rounded-full bg-racing-red motion-safe:animate-pulse"
                  aria-hidden
                />
                Live
              </span>
            ) : pending ? (
              <span className="block font-bold">Waiting for results</span>
            ) : null
          }
        >
          {hasResult ? <ResultRow top5={session.top5} /> : null}
        </RaceBlockHeader>
      </div>
      {h2h ? (
        <div className="border-t border-ink px-3 py-2.5 sm:px-4">
          <H2HWinnersRow h2h={session.h2h!} />
        </div>
      ) : null}
    </>
  );
}
