import { useViewerSession } from '@/integrations/clerk/useViewerSession';
import { api } from '@convex-generated/api';
import { createFileRoute, Link, notFound } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Trophy } from 'lucide-react';
import { useEffect, useState } from 'react';

import { Button } from '@/components/Button/Button';
import { DevNowPanel } from '@/components/DevNowPanel';
import { RandomizeButton } from '@/components/RandomizeButton';
import {
  getRaceSessionLockAt,
  getRaceSessionStartAt,
} from '@/lib/raceSessions';
import type { SessionType } from '@/lib/sessions';
import {
  getSessionsForWeekend,
  SESSION_LABELS,
  SESSION_LABELS_SHORT,
} from '@/lib/sessions';
import { SHOW_DEV_TIME_CONTROLS } from '@/lib/devFlags';
import { routeQuery } from '@/lib/routeQuery';
import { withLoaderSpan } from '@/lib/loaderSpan';
import { setRaceDataCacheHeaders } from '@/lib/publicPageCacheHeaders';
import { encodeShareCardSearch, parseShareCard } from '@/lib/og/shareCard';
import { racePageWriteupHeadOptions } from '@/lib/raceWriteupSeo';
import { racePageTitle } from '@/lib/racePageTitle';
import { getCircuitSeoFacts } from '@/lib/circuitSeoFacts';
import { isSyntheticRaceSlug } from '@grandprixpicks/shared/syntheticRaces';
import { getCircuitForRace } from '@grandprixpicks/shared/circuits';
import {
  breadcrumbSchema,
  raceOgImageUrl,
  pageMeta,
  shareCardOgImageUrl,
  siteConfig,
  sportsEventSchema,
} from '@/lib/site';
import { RaceEventPage } from './-components/RaceEventPage/RaceEventPage';
import { useRaceWeekendData } from './-hooks/useRaceWeekendData';

/**
 * Swallow a loader query the page can render without.
 *
 * A rejected loader promise is a fatal 500 on Cloudflare — only dev recovers
 * from an SSR throw — so every query on this loader's critical path is a way
 * for the most important page on the site to go down. The race, the roster and
 * the results have to be there, and legitimately take the page with them if
 * they fail. The consensus tables and the "predictions open" date do not: both
 * are supplementary, both have a client subscription behind them that fills
 * them in, and a transient `fetch failed` on one should cost a section rather
 * than the page.
 *
 * Leaving the cache unprimed is the point — the client then fetches normally.
 */
function nonEssential(): null {
  return null;
}

export const Route = createFileRoute('/races/$raceSlug/')({
  validateSearch: (
    search: Record<string, unknown>,
  ): {
    session?: SessionType;
    from?: 'home';
    // Share-card params (see lib/og/shareCard.ts). Kept as raw strings so the
    // URL stays flat; parsed and validated in the loader.
    share?:
      | 'picks'
      | 'result'
      | 'h2h_picks'
      | 'h2h_result'
      | 'h2h_score'
      | 'score';
    picks?: string;
    winners?: string;
    correct?: string;
    total?: string;
    points?: string;
    final?: string;
    by?: string;
  } => {
    const rawSession = search.session;
    const session =
      rawSession === 'quali' ||
      rawSession === 'sprint_quali' ||
      rawSession === 'sprint' ||
      rawSession === 'race'
        ? rawSession
        : undefined;
    const from = search.from === 'home' ? ('home' as const) : undefined;
    const share =
      search.share === 'picks' ||
      search.share === 'result' ||
      search.share === 'h2h_picks' ||
      search.share === 'h2h_result' ||
      search.share === 'h2h_score' ||
      search.share === 'score'
        ? search.share
        : undefined;
    return {
      session,
      from,
      share,
      picks: typeof search.picks === 'string' ? search.picks : undefined,
      winners: typeof search.winners === 'string' ? search.winners : undefined,
      correct: typeof search.correct === 'string' ? search.correct : undefined,
      total: typeof search.total === 'string' ? search.total : undefined,
      points: typeof search.points === 'string' ? search.points : undefined,
      final: typeof search.final === 'string' ? search.final : undefined,
      by: typeof search.by === 'string' ? search.by : undefined,
    };
  },
  // Only depend on share params (so regular session-tab navigation doesn't
  // re-run the loader). shareSession mirrors `session` for the picks card.
  loaderDeps: ({ search }) =>
    search.share === undefined
      ? {}
      : {
          share: search.share,
          picks: search.picks,
          winners: search.winners,
          correct: search.correct,
          total: search.total,
          points: search.points,
          final: search.final,
          by: search.by,
          shareSession: search.session,
        },
  component: RaceDetailPage,
  loader: ({ context, params, deps }) =>
    withLoaderSpan('/races/$raceSlug', 2, async () => {
      await setRaceDataCacheHeaders();

      const [race, nextRace] = await Promise.all([
        context.queryClient.ensureQueryData(
          routeQuery(api.races.getRaceBySlug, { slug: params.raceSlug }),
        ),
        context.queryClient.ensureQueryData(routeQuery(api.races.getNextRace)),
      ]);
      if (!race) {
        throw notFound();
      }
      // The driver roster is fetched server-side so a signed-out visitor (and
      // search-engine crawlers, which don't run the client Convex subscriptions)
      // get a real, crawlable grid on the page instead of an empty sign-in gate.
      // It is pinned to this race's round so the SSR markup shows the grid that
      // raced it, which for a past race is not today's grid.
      //
      // Published results are public, so fetch them server-side too: a finished
      // race then renders its actual finishing order in the SSR HTML (crawlable,
      // and visible before the client Convex subscriptions boot) rather than an
      // empty table. Upcoming races have no results, so this is a single cheap
      // query for them.
      //
      // All three depend only on the race, so they share one round trip.
      //
      // The per-session results used to be a third wave, because they waited for
      // `getAllResultsForRace` to say which sessions were published. They did
      // not need to: which sessions a weekend HAS is a property of the weekend,
      // and `getSessionsForWeekend` answers it from `hasSprint`, which we are
      // already holding. Asking all of them up front costs no extra trip, and
      // the ones with nothing published answer null and are dropped below, so
      // `resultsBySession` keeps exactly the keys it had.
      //
      // Worth the care: this loader ran three sequential waves, and prod served
      // this page with a 1.7-2.7s TTFB against 0.14s for a route that fetches
      // nothing. The queries are not slow; the trips are.
      // Consensus joins this wave rather than adding one: it depends only on
      // the race, and it is content a crawler must see in the SSR HTML, so it
      // cannot be a client subscription. `getSessionConsensus` answers null
      // for any session that has not locked, so the unopened weekends that
      // make up most of the calendar pay one cheap query per session.
      const [
        drivers,
        availableSessions,
        resultEntries,
        consensusEntries,
        predictionOpenAt,
      ] = await Promise.all([
        context.queryClient.ensureQueryData(
          routeQuery(api.drivers.listDrivers, {
            round: race.round,
            season: race.season,
            // Matches what the client subscription asks for. If SSR resolved a
            // narrower roster, a saved pick naming a replaced driver would
            // render as four slots server-side and five after hydration.
            includeNotRacing: true,
          }),
        ),
        context.queryClient.ensureQueryData(
          routeQuery(api.results.getAllResultsForRace, { raceId: race._id }),
        ),
        Promise.all(
          getSessionsForWeekend(race.hasSprint ?? false).map(
            async (sessionType) =>
              [
                sessionType,
                await context.queryClient.ensureQueryData(
                  routeQuery(api.results.getResultForRace, {
                    raceId: race._id,
                    sessionType,
                  }),
                ),
              ] as const,
          ),
        ),
        Promise.all(
          getSessionsForWeekend(race.hasSprint ?? false).map(
            async (sessionType) =>
              [
                sessionType,
                await context.queryClient
                  .ensureQueryData(
                    routeQuery(api.consensus.getSessionConsensus, {
                      raceId: race._id,
                      sessionType,
                    }),
                  )
                  .catch(nonEssential),
              ] as const,
          ),
        ),
        // Client-only until now, which is why the SSR HTML of every unopened
        // round fell back to "Check back soon" — the one line on the page for
        // a visitor who cannot play yet, and filler rather than a fact. From
        // the loader it renders the real date instead.
        context.queryClient
          .ensureQueryData(
            routeQuery(api.races.getPredictionOpenAt, { raceId: race._id }),
          )
          .catch(nonEssential),
      ]);
      const consensusBySession = Object.fromEntries(
        consensusEntries.filter(([, consensus]) => consensus != null),
      );
      const initialResults = {
        availableSessions,
        resultsBySession: Object.fromEntries(
          resultEntries.filter(([, result]) => result != null),
        ),
      };
      const shareCard =
        'share' in deps
          ? parseShareCard({ ...deps, session: deps.shareSession })
          : null;
      return {
        race,
        nextRace,
        drivers,
        initialResults,
        consensusBySession,
        predictionOpenAt,
        shareCard,
      };
    }),
  // A different race is a different page. The editing session and unsaved
  // flags live in the component, and the router reuses it across
  // `/races/a` → `/races/b`, so an open editor carried over to the next race.
  remountDeps: ({ params }) => params.raceSlug,
  head: ({ loaderData, params }) => {
    const race = loaderData?.race;
    const shareCard = loaderData?.shareCard ?? null;
    // A shared result link carries its own card. The bare race URL — the one
    // in the sitemap, and the one people actually paste — used to fall back to
    // the site-wide image, so all 35 race pages previewed identically. The
    // per-race renderer already existed for the home page's card; this points
    // the race pages at it too.
    const ogImage = shareCard
      ? shareCardOgImageUrl({
          race: params.raceSlug,
          ...encodeShareCardSearch(shareCard),
        })
      : raceOgImageUrl(params.raceSlug);
    const title =
      race &&
      (shareCard?.variant === 'result' ||
        shareCard?.variant === 'h2h_result' ||
        shareCard?.variant === 'h2h_score')
        ? `${SESSION_LABELS[shareCard.session]} ${shareCard.variant.startsWith('h2h_') ? 'H2H ' : ''}Results: ${race.name} | Grand Prix Picks`
        : race
          ? race.status === 'finished'
            ? racePageTitle(race.name, race.season, 'Results')
            : racePageTitle(race.name, race.season, 'Predictions')
          : 'Race Predictions | Grand Prix Picks';
    const description =
      race && shareCard?.variant === 'result'
        ? `Official ${SESSION_LABELS[shareCard.session].toLowerCase()} top 5 for the ${race.name}.`
        : race &&
            (shareCard?.variant === 'h2h_result' ||
              shareCard?.variant === 'h2h_score')
          ? `${SESSION_LABELS[shareCard.session]} team-mate Head-to-Head results for the ${race.name}.`
          : race
            ? raceDescription(
                race,
                loaderData?.initialResults?.resultsBySession?.race
                  ?.enrichedClassification,
              )
            : 'Pick your top 5 finishers for this Grand Prix and compete on the season leaderboard.';
    const scripts: { type: string; children: string }[] = [];
    if (race) {
      const circuit = getCircuitForRace(race.slug);
      scripts.push({
        type: 'application/ld+json',
        children: JSON.stringify({
          '@context': 'https://schema.org',
          '@graph': [
            // Built by the shared builder so this node and the write-up
            // pages' cannot drift apart again; `location` is required there,
            // which is the field Search Console rejected the stub for.
            ...(circuit
              ? [
                  sportsEventSchema({
                    name: race.name,
                    startAt: race.raceStartAt,
                    path: `/races/${params.raceSlug}`,
                    description,
                    image: ogImage,
                    location: circuit,
                    cancelled: race.status === 'cancelled',
                  }),
                ]
              : []),
            breadcrumbSchema(`/races/${params.raceSlug}`, [
              { name: 'Races', path: '/races' },
              { name: race.name, path: `/races/${params.raceSlug}` },
            ]),
            // The classification itself. A page titled "<race> <year> Results"
            // previously carried no results in its structured data at all: the
            // graph described when and where the event happened and never what
            // occurred at it.
            ...raceClassificationSchema(
              params.raceSlug,
              loaderData?.initialResults?.resultsBySession?.race
                ?.enrichedClassification,
            ),
          ],
        }),
      });
    }
    return {
      ...pageMeta({
        title,
        description,
        path: `/races/${params.raceSlug}`,
        image: ogImage,
        ...racePageWriteupHeadOptions(params.raceSlug),
      }),
      scripts,
    };
  },
});

/**
 * What the snippet for a race page should say.
 *
 * Both halves of this used to be one template with the race name swapped in,
 * so twelve finished races described themselves identically and six upcoming
 * ones did the same. A page that says "full results for the X Grand Prix"
 * tells a searcher nothing they did not know from the title; naming the winner
 * is the whole reason they are searching.
 *
 * Everything used here is already in the loader, so neither branch costs a
 * query. When a finished race has no published classification the wording
 * falls back rather than asserting a result that does not exist.
 */
function raceDescription(
  race: { name: string; season: number; slug: string; status: string },
  classification: { position: number; displayName: string }[] | undefined,
): string {
  if (race.status === 'finished') {
    const podium = (classification ?? [])
      .filter((entry) => entry.position <= 3)
      .sort((a, b) => a.position - b.position);
    if (podium.length === 3) {
      return `${podium[0].displayName} won the ${race.season} ${race.name} ahead of ${podium[1].displayName} and ${podium[2].displayName}. Full classification and how players scored.`;
    }
    return `Full classification and top 5 finishers for the ${race.season} ${race.name}, with qualifying results and how Grand Prix Picks players scored their predictions.`;
  }

  // For a race nobody has run yet, the differentiator is the venue: how hard
  // it is to pass there is exactly the judgement a player is about to make.
  const facts = getCircuitSeoFacts(getCircuitForRace(race.slug)?.slug ?? '');
  if (facts) {
    return `Pick your top 5 for the ${race.season} ${race.name} at ${facts.shortName}, where overtaking is ${facts.overtaking} and upset risk is ${facts.upsetRisk}. Free to play.`;
  }
  return `Pick your top 5 finishers for the ${race.season} ${race.name} and compete on the season leaderboard.`;
}

/**
 * The finishing order as an `ItemList`, for a race that has one.
 *
 * Returns an empty array when the race session has not been published, so the
 * graph never asserts a result that does not exist yet.
 */
function raceClassificationSchema(
  raceSlug: string,
  classification:
    | { position: number; displayName: string; team?: string | null }[]
    | undefined,
) {
  if (!classification || classification.length === 0) {
    return [];
  }
  return [
    {
      '@type': 'ItemList',
      '@id': `${siteConfig.url}/races/${raceSlug}#classification`,
      name: 'Race classification',
      numberOfItems: classification.length,
      itemListOrder: 'https://schema.org/ItemListOrderAscending',
      itemListElement: classification.map((entry) => ({
        '@type': 'ListItem',
        position: entry.position,
        item: {
          '@type': 'Person',
          name: entry.displayName,
          ...(entry.team && {
            memberOf: { '@type': 'SportsTeam', name: entry.team },
          }),
        },
      })),
    },
  ];
}

function BackToRacesLink() {
  return (
    <Button asChild variant="text" size="sm" leftIcon={ArrowLeft}>
      <Link to="/races">Back to races</Link>
    </Button>
  );
}

function BackToHomeLink() {
  return (
    <Button asChild variant="text" size="sm" leftIcon={ArrowLeft}>
      <Link to="/">Back to home</Link>
    </Button>
  );
}

function LeaderboardLink({ raceId }: { raceId: string }) {
  return (
    <Button asChild variant="text" size="sm" leftIcon={Trophy}>
      <Link to="/leaderboard" search={{ time: 'weekend', raceId }}>
        Leaderboard
      </Link>
    </Button>
  );
}

function RaceNotFound() {
  return (
    <div className="min-h-full bg-page">
      <div className="mx-auto max-w-4xl p-4">
        <BackToRacesLink />
        <div className="py-16 text-center">
          <h1 className="mb-2 text-2xl font-semibold text-text">
            Race not found
          </h1>
          <p className="text-text-muted">
            This race doesn't exist or has been removed.
          </p>
        </div>
      </div>
    </div>
  );
}

function RaceDetailPage() {
  const { raceSlug } = Route.useParams();
  const {
    race: initialRace,
    nextRace: initialNextRace,
    drivers,
    initialResults,
    consensusBySession,
    predictionOpenAt: initialPredictionOpenAt,
  } = Route.useLoaderData();
  // `race` and `nextRace` are the only loader reads on this page with no live
  // subscription behind them, so they get their own observers: that is what
  // keeps their cache entries subscribed, which an infinite stale time
  // otherwise leaves frozen. The roster and the published results need no
  // equivalent here — `RaceEventPage` and `useRaceWeekendData` already
  // subscribe to both and treat these loader values as first-paint seed.
  const { data: liveRace } = useQuery(
    routeQuery(api.races.getRaceBySlug, { slug: raceSlug }),
  );
  const { data: liveNextRace } = useQuery(routeQuery(api.races.getNextRace));
  const race = liveRace ?? initialRace;
  const nextRace = liveNextRace ?? initialNextRace;
  const navigate = Route.useNavigate();
  const search = Route.useSearch();
  const { from } = search;
  // Auth is resolved on the server (see useViewerSession) so the page renders
  // real content on the first paint — and for crawlers, which never boot Clerk's
  // client SDK — instead of blocking on a spinner. `isSignedIn` never downgrades
  // to signed-out during Clerk's boot transient (which would flash the signed-out
  // preview at a returning user). `isAuthLoaded` is false only while a
  // known-signed-in viewer's session is still confirming, so we wait to load
  // their picks before painting; anonymous visitors never wait.
  const { isSignedIn, confirmedSignedIn } = useViewerSession();
  const isAuthLoaded = confirmedSignedIn || !isSignedIn;

  const {
    now,
    weekendSessions,
    trackTimeZone,
    cardData,
    scores,
    weekendPredictions,
    isViewerPredictionDataLoading,
    hasPredictions,
    hasH2HPredictions,
    hasAnyPicks,
    hasPublishedResults,
    publishedSessionSet,
    h2hPointsBySession,
    h2hScoresBySession,
    liveSnapshot,
    pointsSoFar,
    allEventsScored,
    scoredEventCount,
    isTop5SavedForSession,
    isH2HSavedForSession,
  } = useRaceWeekendData({
    race,
    isAuthLoaded,
    isSignedIn: !!isSignedIn,
    initialResults,
    initialPredictionOpenAt,
  });

  function getSessionLockAt(session: SessionType): number {
    return race ? getRaceSessionLockAt(race, session) : 0;
  }
  function getSessionStartAt(session: SessionType): number {
    return race ? getRaceSessionStartAt(race, session) : 0;
  }
  const nextOpenSession = weekendSessions.find(
    (session) => now < getSessionLockAt(session),
  );
  const defaultSession: SessionType =
    nextOpenSession ?? weekendSessions[weekendSessions.length - 1];
  const selectedSession: SessionType =
    search.session && weekendSessions.includes(search.session)
      ? search.session
      : defaultSession;
  const [top5EditingSession, setTop5EditingSession] =
    useState<SessionType | null>(null);
  const [h2hEditingSession, setH2hEditingSession] =
    useState<SessionType | null>(null);
  const [top5HasUnsavedChanges, setTop5HasUnsavedChanges] = useState(false);
  const [h2hHasUnsavedChanges, setH2hHasUnsavedChanges] = useState(false);

  function handleSessionTabChange(nextSession: SessionType) {
    if (nextSession === selectedSession) {
      return;
    }

    // No unsaved-changes guard needed here: picks are only edited inside the
    // focus overlay, which covers the tab bar — the overlay's own close
    // confirm handles dirty state before tabs are reachable again.
    setTop5EditingSession(null);
    setH2hEditingSession(null);
    setTop5HasUnsavedChanges(false);
    setH2hHasUnsavedChanges(false);
    void navigate({
      to: '/races/$raceSlug',
      params: { raceSlug: race?.slug ?? '' },
      search: (prev) => ({
        ...prev,
        session: nextSession,
      }),
      replace: true,
    });
  }

  useEffect(() => {
    if (!top5EditingSession) {
      // Closing this editor discards its local dirty marker.
      // oxlint-disable-next-line react/set-state-in-effect
      setTop5HasUnsavedChanges(false);
    }
  }, [top5EditingSession]);

  useEffect(() => {
    if (!h2hEditingSession) {
      // Closing this editor discards its local dirty marker.
      // oxlint-disable-next-line react/set-state-in-effect
      setH2hHasUnsavedChanges(false);
    }
  }, [h2hEditingSession]);

  const hasSprintWeekend = race?.hasSprint ?? false;

  const predictionSessionOptions = weekendSessions.map((session) => {
    const sessionData = cardData?.sessions[session] ?? null;
    const hasResults = sessionData?.hasResults ?? false;
    const isLocked = sessionData?.isLocked ?? false;
    const sessionPoints =
      (scores?.[session]?.points ?? 0) + h2hPointsBySession[session];
    const sessionPicksComplete =
      isTop5SavedForSession(session) && isH2HSavedForSession(session);
    // `+N` is the viewer's own score for the session. Signed out it is always
    // `+0`, so show the session's state instead of a meaningless zero.
    const secondaryIsScore = hasResults && isSignedIn;
    const secondaryLabel = secondaryIsScore
      ? `+${sessionPoints}`
      : hasResults
        ? 'Scored'
        : isLocked
          ? 'Locked'
          : sessionPicksComplete
            ? 'Picked'
            : 'Open';
    // The accent marks the *selected* tab and nothing else here. It used to
    // also colour every "results in" and "picked" badge, so a fully scored
    // weekend put five chartreuse elements in one 36px strip and the active
    // tab stopped reading as active. Amber still means attention (locked).
    // `hasResults` is checked before `isLocked` because a scored session is
    // also a locked one: ordering these the other way painted all four badges
    // amber on a finished weekend, which is the same "one loud colour across
    // the whole strip" problem the accent had.
    const secondaryClassName = secondaryIsScore
      ? 'gpp-mono text-text'
      : hasResults
        ? 'text-text-muted'
        : isLocked
          ? 'text-warning'
          : 'text-text-muted';

    const fullLabel = SESSION_LABELS[session];
    const shortLabel = hasSprintWeekend
      ? SESSION_LABELS_SHORT[session]
      : fullLabel;

    return {
      value: session,
      label: (
        // Stacked on mobile so the status badge fits: it used to be
        // `hidden sm:inline`, which left phone users with no session status
        // at all. The abbreviation is spoken in full rather than explained by
        // a tooltip, which touch cannot open.
        <span className="flex flex-col items-center gap-0.5 sm:flex-row sm:items-baseline sm:gap-1.5">
          <span aria-hidden="true">
            <span className="hidden sm:inline">{fullLabel}</span>
            <span className="sm:hidden">{shortLabel}</span>
          </span>
          <span className="sr-only">{fullLabel}</span>
          <span
            className={`text-xs leading-none font-medium ${secondaryClassName}`}
          >
            {secondaryLabel}
          </span>
        </span>
      ),
    };
  });

  if (race === null) {
    return <RaceNotFound />;
  }
  const currentRace = race;

  // A scenario fixture is never the next calendar race, but it takes picks
  // when opened on purpose, as the backend allows (`isRaceAcceptingPredictions`).
  // Without this every e2e picks test met "Not yet open".
  const isNextRace =
    Boolean(nextRace && nextRace._id === currentRace._id) ||
    isSyntheticRaceSlug(currentRace.slug);
  const isPredictable = currentRace.status === 'upcoming' && isNextRace;

  return (
    <>
      <RaceEventPage
        race={currentRace}
        isNextRace={isNextRace}
        nextRace={nextRace}
        viewer={{ isAuthLoaded, isSignedIn: !!isSignedIn }}
        drivers={drivers}
        initialResults={initialResults}
        consensusBySession={consensusBySession}
        isPredictionsLoading={
          (isPredictable && isSignedIn && weekendPredictions === undefined) ||
          isViewerPredictionDataLoading
        }
        isViewerPredictionDataLoading={isViewerPredictionDataLoading}
        weekendStatus={{
          hasPredictions,
          hasH2HPredictions,
          hasAnyPicks,
          hasPublishedResults,
          allEventsScored,
          pointsSoFar,
          scoredEventCount,
        }}
        schedule={{
          weekendSessions,
          trackTimeZone,
          getStartAt: getSessionStartAt,
          getLockAt: getSessionLockAt,
          isPublished: (session) => publishedSessionSet.has(session),
        }}
        selectedSession={selectedSession}
        onSelectedSessionChange={handleSessionTabChange}
        sessionTabOptions={predictionSessionOptions}
        top5SelectedSessionDone={isTop5SavedForSession(selectedSession)}
        h2hSelectedSessionDone={isH2HSavedForSession(selectedSession)}
        cardData={cardData}
        h2hScoresBySession={h2hScoresBySession}
        liveSnapshot={liveSnapshot}
        top5Editing={{
          session: top5EditingSession,
          onSessionChange: setTop5EditingSession,
          hasUnsavedChanges: top5HasUnsavedChanges,
          onDirtyChange: setTop5HasUnsavedChanges,
        }}
        h2hEditing={{
          session: h2hEditingSession,
          onSessionChange: setH2hEditingSession,
          hasUnsavedChanges: h2hHasUnsavedChanges,
          onDirtyChange: setH2hHasUnsavedChanges,
        }}
        existingTop5PicksBySession={weekendPredictions?.predictions}
        randomizeControl={
          <RandomizeButton
            raceId={race._id}
            hasPredictions={hasPredictions}
            hasH2HPredictions={hasH2HPredictions}
          />
        }
        backLink={from === 'home' ? <BackToHomeLink /> : <BackToRacesLink />}
        leaderboardLink={<LeaderboardLink raceId={race._id} />}
      />
      {SHOW_DEV_TIME_CONTROLS ? (
        <DevNowPanel race={currentRace} now={now} />
      ) : null}
    </>
  );
}
