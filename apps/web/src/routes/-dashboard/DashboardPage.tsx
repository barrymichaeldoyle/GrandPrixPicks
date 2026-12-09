import { api } from '@convex-generated/api';
import type { Doc } from '@convex-generated/dataModel';
import { useQuery } from '@/integrations/convex/query';

import { AppPageLayout, RailItem } from '@/components/AppPageLayout';
import { FeedbackCard } from '@/components/dashboard/FeedbackCard';
import { LatestResultCard } from '@/components/dashboard/LatestResultCard';
import { MyLeaguesCard } from '@/components/dashboard/MyLeaguesCard';
import { NextSeasonCalendarCard } from '@/components/dashboard/NextSeasonCalendarCard';
import { ProfileCard } from '@/components/dashboard/ProfileCard';
import { QuickLinksCard } from '@/components/dashboard/QuickLinksCard';
import { RailFooterLinks } from '@/components/dashboard/RailFooterLinks';
import { SeasonStandingCard } from '@/components/dashboard/SeasonStandingCard';
import { SuggestedFollowsCard } from '@/components/dashboard/SuggestedFollowsCard';
import type { H2HMatchup } from '@/components/H2HMatchupGrid';
import { FeedContent } from '@/components/feed/FeedContent';
import { LiveClassificationCard } from '@/components/feed/LiveClassificationCard';
import { useFeedOffersFollows } from '@/components/feed/followSuggestions';
import { sessionGroupKey } from '@/components/feed/groupFeedEvents';
import {
  curtainGateName,
  useAuthCurtainGate,
} from '@/integrations/clerk/auth-curtain';
import { promotedRaceRecap } from '@grandprixpicks/shared/raceRecap';
import { seasonPicksCardPlacement } from '@grandprixpicks/shared/seasonPicksSurfaces';
import { useIsBefore } from '@/lib/testing/now';
import { useSeasonPicksAnnounced } from '@/lib/seasonPicksFlag';
import { bucketWeatherNow } from '@/lib/weatherNow';
import { WeekendCardSkeleton } from '@/components/WeekendCardSkeleton';
import { useConvexAuth } from 'convex/react';
import { useState } from 'react';

import { DashboardFamilyPicks } from './DashboardFamilyPicks';
import { DashboardPracticeCard } from './DashboardPracticeCard';
import { DashboardSeasonCard } from './DashboardSeasonCard';
import { DashboardSeasonPicksCard } from './DashboardSeasonPicksCard';
import { DashboardStartingGridCard } from './DashboardStartingGridCard';
import { DashboardWeekendPicks } from './DashboardWeekendPicks';
import type { DashboardSsrData } from './ssr';
import {
  firstSessionLockAt,
  liveOrSsr,
  picksFollowFeed,
  weekendPicksReady,
  weekendReflectsViewer,
} from './dashboardState';

export function DashboardPage({
  initialDrivers = [],
  initialMatchups,
  initialDashboard,
}: {
  initialDrivers?: Doc<'drivers'>[];
  initialMatchups?: H2HMatchup[];
  /** The viewer's own above-the-fold data, read as the viewer during SSR.
   *  Null whenever that read could not happen — see `./ssr`. */
  initialDashboard?: DashboardSsrData | null;
} = {}) {
  /*
   * `?? initial` and not `||`, and `!== undefined` rather than truthiness,
   * because these queries use null as an answer: null means "no open weekend"
   * and undefined means "has not answered yet". Only the second one should fall
   * back to the SSR value.
   *
   * The fallback is what renders on the server, where the live query has
   * nothing, and again through hydration until the socket's first answer — so
   * the card does not fill in, empty out and fill in again. Once Convex
   * answers, its value wins for good; nothing here goes stale.
   */
  const currentWeekend = liveOrSsr(
    useQuery(api.races.getCurrentWeekend, {}),
    initialDashboard?.weekend ?? undefined,
  );
  /*
   * The viewer's own reads wait for the token to reach Convex. Subscribed any
   * earlier they answer as a guest, and that answer is a real null or an empty
   * list, which `liveOrSsr` lets win: a reload painted the server's "your
   * leagues", emptied it, then filled it back in when auth landed. Skipped,
   * they stay undefined and the SSR value holds until the real answer.
   */
  const { isAuthenticated } = useConvexAuth();
  const me = liveOrSsr(
    useQuery(api.users.me, isAuthenticated ? {} : 'skip'),
    initialDashboard?.me ?? undefined,
  );
  const latestScoredWeekend = liveOrSsr(
    useQuery(
      api.predictions.getMyLatestScoredWeekend,
      me && isAuthenticated ? {} : 'skip',
    ),
    initialDashboard ? initialDashboard.latestScoredWeekend : undefined,
  );
  const seasonLeaderboard = liveOrSsr(
    useQuery(api.leaderboards.getCombinedSeasonLeaderboard, { limit: 3 }),
    initialDashboard?.seasonLeaderboard ?? undefined,
  );
  const leagues = liveOrSsr(
    useQuery(api.leagues.getMyLeagues, isAuthenticated ? {} : 'skip'),
    initialDashboard?.leagues ?? undefined,
  );
  // Bucketed so a client navigation reuses the cached subscription instead of
  // asking again with a unique `Date.now()`. See `bucketWeatherNow`.
  const [weatherNow] = useState(
    () => initialDashboard?.weatherNow ?? bucketWeatherNow(Date.now()),
  );
  const weather = liveOrSsr(
    useQuery(api.weather.getUpcoming, { now: weatherNow }),
    initialDashboard?.weather ?? undefined,
  );
  // Seed the focused result query so the combined board starts immediately.
  // A live null clears the SSR seed when the player no longer has scores.
  const latestRaceLeaderboard = useQuery(
    api.leaderboards.getCombinedRaceLeaderboard,
    latestScoredWeekend ? { raceId: latestScoredWeekend.raceId } : 'skip',
  );

  /*
   * The results-first window. For the eight hours after a race starts, the
   * weekend that just ran leads this page and the picker for the next round
   * follows it: a player who has just watched a Grand Prix came here to see how
   * they did, and the calendar advancing the moment results are published took
   * that away from them.
   *
   * What leads is the feed, not a card of its own. There used to be a recap
   * card above it reporting the same race — the classified top five, the H2H
   * winners, the followed players and what they scored — directly above a feed
   * whose race-result group says all of that with the picks attached. One
   * report per race: the feed's, because it is the one that shows the picks.
   * All the recap has left to decide is the order below.
   *
   * The backend applies no clock of its own — a Convex query re-runs when its
   * data changes, never because time passed — so it returns the race and the
   * instant the window closes, and the boundary is read here. See
   * `home.loadRaceRecap`.
   */
  const recap = liveOrSsr(
    useQuery(api.home.getRaceRecap, {}),
    /*
     * `initialDashboard ? … : undefined`, not `?? undefined` as the cards above
     * use. Their null is rare; this one is the normal state of most of the
     * calendar, because there is no race in the last 24 hours. Collapsing it to
     * `undefined` would hand the curtain gate below a "still loading" on nearly
     * every load and wait for a socket answer the server already had.
     */
    initialDashboard ? initialDashboard.recap : undefined,
  );
  /*
   * The finished season, which takes the picks card's place through the off
   * season: null for the whole of a season, and again from the moment next
   * season's first race is open for picks. See
   * `seasonRecap.getMyOffSeasonRecap` for the gate. Waits for auth like the
   * other viewer reads, and its null is the normal answer, so the seed is
   * `initialDashboard ? … : undefined` for the reason `recap` gives below.
   */
  const offSeason = liveOrSsr(
    useQuery(
      api.seasonRecap.getMyOffSeasonRecap,
      isAuthenticated ? {} : 'skip',
    ),
    initialDashboard ? initialDashboard.offSeason : undefined,
  );
  /*
   * Season picks (`docs/season-picks.md`). Nothing is read, and nothing below
   * changes, until they are announced: both queries skip and the SSR payload
   * carries null. See `SEASON_PICKS_ANNOUNCED_AT`.
   */
  const seasonPicksAnnounced = useSeasonPicksAnnounced();
  const mySeasonPicks = liveOrSsr(
    useQuery(
      api.seasonPicks.getMySeasonPicks,
      seasonPicksAnnounced && isAuthenticated ? {} : 'skip',
    ),
    initialDashboard?.seasonPicks?.mine,
  );
  const seasonPicksGrid = liveOrSsr(
    useQuery(
      api.seasonPicks.getSeasonPicksGrid,
      seasonPicksAnnounced && mySeasonPicks
        ? { season: mySeasonPicks.season, scope: 'season_picks' }
        : 'skip',
    ),
    initialDashboard?.seasonPicks?.grid,
  );
  const withinResultsWindow = useIsBefore(
    recap?.windowEndsAt,
    recap?.serverNow,
  );
  const promotedRecap = promotedRaceRecap(
    recap,
    currentWeekend?.race._id,
    withinResultsWindow,
  );

  /*
   * The centre column's reading order turns on the weekend's first lock. Until
   * it passes, practice informs a pick that is still open and sits above the
   * feed. Once it passes, the feed is carrying every followed player's picks
   * for the session that just locked — what a player opens the page for during
   * a session — and practice is lap times from before the grid was set, so the
   * two swap.
   *
   * Read from the clock rather than from the payload's `isLocked`, for the
   * same reason as the results-first window above: a Convex query re-runs when
   * its data changes and never because time passed, so a page left open
   * through qualifying would otherwise keep the pre-lock order until something
   * else happened to refresh the weekend. Seeded with `serverNow` so the
   * server and the hydration render agree on the order.
   */
  const firstLockAt = currentWeekend
    ? firstSessionLockAt(currentWeekend.sessions)
    : null;
  const beforeFirstLock = useIsBefore(firstLockAt, currentWeekend?.serverNow);
  const practiceLeadsFeed = firstLockAt === null || beforeFirstLock;

  /*
   * Where practice goes once the weekend's first session has locked: under the
   * most recent session of this weekend that the feed is actually carrying.
   *
   * In reverse weekend order, and the feed takes the first one it has, so this
   * finds "the session that just happened" without asking what time it is —
   * which matters here for the same reason the order above is read from the
   * clock rather than the payload. A weekend with no session in the stream
   * yet leaves the block leading the feed, which is where it was anyway.
   */
  const practiceSlotKeys = currentWeekend
    ? ([...currentWeekend.sessions]
        .map((session) => session.sessionType)
        .reverse()
        .map((sessionType) =>
          sessionGroupKey(currentWeekend.race._id, sessionType),
        ) as readonly string[])
    : null;

  // Both null (no scored weekend) and a result are answered states.
  const latestResultReady =
    latestScoredWeekend !== undefined &&
    (latestScoredWeekend === null || latestRaceLeaderboard !== undefined);

  /**
   * Holds the sign-in curtain until above-the-fold rails + weekend chrome are
   * final. The feed below is deliberately excluded. Each read is named so a
   * curtain timeout reports which one never answered.
   */
  const curtainWaiting = {
    me: me === undefined,
    weekend: currentWeekend === undefined,
    // `!== undefined` only says the query answered; the first answer can still
    // be the pre-auth one, whose weekend chrome is not final.
    weekendViewer:
      currentWeekend != null && !weekendReflectsViewer(currentWeekend.sessions),
    seasonLeaderboard: seasonLeaderboard === undefined,
    leagues: leagues === undefined,
    weather: weather === undefined,
    recap: recap === undefined,
    // Only decides anything when there is no weekend to show.
    offSeason: currentWeekend === null && offSeason === undefined,
    latestResult: !latestResultReady,
    // Only while announced, so the unannounced gate is the one it always was.
    ...(seasonPicksAnnounced
      ? {
          seasonPicks:
            mySeasonPicks === undefined ||
            (mySeasonPicks !== null && seasonPicksGrid === undefined),
        }
      : {}),
  };
  useAuthCurtainGate(
    !Object.values(curtainWaiting).some(Boolean),
    curtainGateName('dashboard', curtainWaiting),
  );

  const pickerFollowsFeed = picksFollowFeed(
    promotedRecap,
    currentWeekend?.race._id,
  );

  /*
   * Whether the centre column may render at all.
   *
   * The picks card is the page, and everything under it — practice, the
   * activity stream — is context for it. Those two have SSR seeds of their
   * own, so on a load where the server could not read as the viewer they
   * painted immediately while the card above them was still a skeleton: a
   * player scrolling a finished-looking page with a spinner at the top of it.
   * They wait for the card instead, behind its one loader.
   */
  const centerReady =
    weekendPicksReady(currentWeekend) &&
    // With no weekend, the season card and the "no prediction window" notice
    // are both possible; hold the loader until the query that picks between
    // them has answered, rather than painting one and swapping to the other.
    (currentWeekend !== null || offSeason !== undefined);

  // The rail's "Players to follow" card and the stream's empty state are the
  // same query; only one of them shows it.
  const feedOffersFollows = useFeedOffersFollows(initialDashboard?.feedPreview);

  // The SSR picks were read for the weekend the server rendered. Once the
  // weekend moves on they belong to another race, and seeding the new card
  // with them showed last race's Top 5 as this race's picks.
  const ssrSeedMatchesWeekend =
    initialDashboard?.weekend?.race._id === currentWeekend?.race._id;
  /*
   * Through the off season the season card takes the picks card's slot, and
   * with it the slot's two positions: under the final race's result while the
   * results-first window holds (`pickerFollowsFeed`), leading the page after.
   * The news a player comes back for through the winter is the feed below it:
   * `globalNews` stories are authorless feed events, which every viewer's feed
   * carries, so a second news list here would print each story twice.
   */
  /*
   * The season picks card. While season picks are open it leads the column,
   * ahead of the finished season or the weekend: it is the thing a player can
   * act on, and its lock (before testing) comes before any 2027 session's.
   * Once locked it is read-only and follows the lead card, and only until the
   * new season's first weekend: from there its board on `/leaderboard` is
   * where it lives. Null whenever season picks are unannounced.
   *
   * The lock is read from the clock, as the card reads it, and not from the
   * payload's `isLocked`: a page left open across the lock would otherwise
   * keep the lead slot for a card that has just rendered nothing.
   */
  const seasonPicksLocked = !useIsBefore(
    mySeasonPicks?.lockAt,
    currentWeekend?.serverNow,
  );
  const seasonPicksPlacement =
    seasonPicksAnnounced && seasonPicksGrid !== undefined
      ? seasonPicksCardPlacement({
          mine: mySeasonPicks,
          locked: seasonPicksLocked,
          weekendRace: currentWeekend?.race,
        })
      : null;
  const showSeasonPicks = seasonPicksPlacement !== null;
  const seasonPicksLeads = seasonPicksPlacement === 'lead';
  const seasonPicksCard =
    showSeasonPicks && mySeasonPicks && seasonPicksGrid ? (
      <DashboardSeasonPicksCard
        seasonPicks={mySeasonPicks}
        grid={seasonPicksGrid}
        leading={seasonPicksLeads && !pickerFollowsFeed}
        serverNow={currentWeekend?.serverNow}
      />
    ) : null;
  const leadCardLeading = !pickerFollowsFeed && !seasonPicksLeads;

  const picksCard =
    currentWeekend === null && offSeason ? (
      <DashboardSeasonCard offSeason={offSeason} leading={leadCardLeading} />
    ) : currentWeekend === null && offSeason === undefined ? (
      <WeekendCardSkeleton />
    ) : (
      <DashboardWeekendPicks
        // A new race is a new card: its step, drafts and open picker are all
        // per race, and without a key they carried over from the last one.
        // Namespaced: the grid card beside it is keyed by the bare race id.
        key={`picks-${currentWeekend?.race._id}`}
        leading={leadCardLeading}
        weekend={currentWeekend}
        weather={weather}
        initialDrivers={initialDrivers}
        initialMatchups={initialMatchups}
        initialPredictions={
          ssrSeedMatchesWeekend
            ? (initialDashboard?.predictions ?? null)
            : undefined
        }
        initialH2H={
          ssrSeedMatchesWeekend ? (initialDashboard?.h2h ?? null) : undefined
        }
      />
    );

  // Picks for the viewer's family players: nothing when they have none.
  const familyCard = currentWeekend ? (
    <DashboardFamilyPicks
      key={`family-${currentWeekend.race._id}`}
      weekend={currentWeekend}
      drivers={initialDrivers}
    />
  ) : null;

  const gridCard = currentWeekend ? (
    <DashboardStartingGridCard
      key={currentWeekend.race._id}
      raceSlug={currentWeekend.race.slug}
    />
  ) : null;

  const practiceCard = currentWeekend ? (
    <DashboardPracticeCard
      key={currentWeekend.race._id}
      raceId={currentWeekend.race._id}
      raceName={currentWeekend.race.name}
      raceSlug={currentWeekend.race.slug}
      race={currentWeekend.race}
      weather={weather}
      initialResults={initialDashboard?.practice ?? undefined}
    />
  ) : null;

  return (
    <AppPageLayout
      /*
       * `max-md:min-h-dvh`: the centre column is at least a screen tall on a
       * phone, so the rail cards below it can never start inside the first
       * viewport. Prod mobile CLS on this page was 0.8, as two shifts of the
       * same cards: when the dashboard renders client-side (a stale shell,
       * or the curtain's 8s ceiling lifting before the weekend query answers)
       * the centre is a short skeleton, the standing and leagues cards land
       * in view under it, then the weekend and feed arrive and push them off
       * the bottom. With the real content the column is always taller than a
       * screen, so the floor costs nothing once loaded.
       */
      centerClassName="space-y-6 max-md:min-h-dvh"
      /*
       * `RailItem` order is the phone's reading order across both rails.
       *
       * Below `md` these stop being columns beside the picks card and become a
       * run of screens underneath it, so the sequence is chosen for that: the
       * player's own standing first, then leagues, then the last result, with
       * navigation and small print last. The desktop columns keep their own
       * top-to-bottom order, which is just the DOM order within each rail.
       *
       * Empty-state cards are dropped on a phone rather than hidden here: a new
       * player used to meet four consecutive placeholders ("your rank appears
       * after...", "your first result will land here"), which is a poor first
       * impression of a page whose one real job is above them. The rails keep
       * those placeholders, where an empty column would look broken instead.
       * See each card's `hideWhenEmpty`.
       */
      leftLabel="Profile and standings"
      left={
        <>
          {/* The header shows this player their own avatar and name two thumbs
              above, so on a phone this is pure repetition. */}
          <RailItem hideOnMobile>
            <ProfileCard me={me} />
          </RailItem>
          <RailItem order={1}>
            <SeasonStandingCard leaderboard={seasonLeaderboard} hideWhenEmpty />
          </RailItem>
          <RailItem order={5}>
            <QuickLinksCard />
          </RailItem>
        </>
      }
      rightLabel="Leagues and latest result"
      right={
        <>
          {/* The winter only: the same condition that puts the season card
              in the centre. Round 1 opening for picks ends both. */}
          {currentWeekend === null && offSeason ? (
            <RailItem order={1}>
              <NextSeasonCalendarCard />
            </RailItem>
          ) : null}
          <RailItem order={2}>
            <MyLeaguesCard leagues={leagues} />
          </RailItem>
          {/* Stands down while the stream below is offering the same three
              people: see `useFeedOffersFollows`. */}
          {feedOffersFollows ? null : (
            <RailItem order={4}>
              <SuggestedFollowsCard />
            </RailItem>
          )}
          {/* Carries the weekend total and position for the race that just
              ran. It used to be suppressed while the recap card led the
              centre column with the same two numbers; the recap card is gone,
              so this is where they live again. */}
          <RailItem order={3}>
            <LatestResultCard
              weekend={latestScoredWeekend}
              leaderboard={latestRaceLeaderboard}
              loading={!latestResultReady}
              hideWhenEmpty
            />
          </RailItem>
          {/* Under the latest result, which is the moment a player has just
              seen how they did and has an opinion about the game. On a phone
              it lands after the navigation instead: the run of rail cards is
              already long there, and an ask is the last thing to reach, not
              something to scroll past on the way to the small print. */}
          <RailItem order={6}>
            <FeedbackCard />
          </RailItem>
          <RailItem order={7}>
            <RailFooterLinks />
          </RailItem>
        </>
      }
    >
      {/* One stack on a phone: the picks card, practice and the news block
          all bleed to the glass, so a column gap between them was a stripe of
          page background that read as three separate frames. From `md` they
          are inset cards again and take the column's ordinary rhythm. The ad
          stays outside so it keeps its gap. */}
      <div className="flex flex-col gap-0 md:gap-6">
        {/* While the weekend is still loading this is the skeleton, and it is
            the only thing on the centre column: everything below waits with
            it. Practice and the feed both have their own seeds and used to
            arrive under a spinning picks card, which read as a page that had
            finished loading around a hole. One loader, then the whole
            column. */}
        {pickerFollowsFeed && centerReady ? null : (
          <>
            {seasonPicksLeads ? seasonPicksCard : null}
            {picksCard}
            {familyCard}
            {seasonPicksLeads ? null : seasonPicksCard}
            {gridCard}
          </>
        )}

        {centerReady ? (
          <>
            {/* A running session is newer than the completed practice results,
                so its live order leads them until the final sheet publishes. */}
            <LiveClassificationCard />
            {/* Under the picks: practice informs the pick above it but scores
                nothing, so it must not lead. Keyed by race so the disclosure
                state cannot carry over when the weekend advances. */}
            {practiceLeadsFeed ? practiceCard : null}

            {/* No "See all" any more: this *is* all of it. The standalone
                /feed page rendered the same component and has been removed. */}
            <FeedContent
              initialPage={initialDashboard?.feedPreview}
              gridRaceSlug={currentWeekend?.race.slug ?? null}
              /* Both of these are page positions that are really positions in
                 this stream. The picks card sits under the result of the race
                 just run for the length of the results-first window, with
                 everything else — qualifying, the week's activity, Load more —
                 below both (see `pickerFollowsFeed`). Practice sits under the
                 session that has locked since, where lap times from before the
                 grid was set read as context for the picks beside them rather
                 than as a block stranded under the whole feed. */
              interleaved={[
                ...(pickerFollowsFeed && promotedRecap
                  ? [
                      {
                        afterSessionKey: sessionGroupKey(
                          promotedRecap.race.id,
                          'race',
                        ),
                        node: (
                          <>
                            {seasonPicksLeads ? seasonPicksCard : null}
                            {picksCard}
                            {seasonPicksLeads ? null : seasonPicksCard}
                            {gridCard}
                          </>
                        ),
                      },
                    ]
                  : []),
                ...(practiceLeadsFeed || !practiceSlotKeys || !practiceCard
                  ? []
                  : [
                      { afterSessionKey: practiceSlotKeys, node: practiceCard },
                    ]),
              ]}
            />
          </>
        ) : null}
      </div>
    </AppPageLayout>
  );
}
