import { useViewerSession } from '@/integrations/clerk/useViewerSession';
import { api } from '@convex-generated/api';
import {
  createFileRoute,
  Link,
  notFound,
  redirect,
} from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { practiceGapOrLap } from '@grandprixpicks/shared/practice';
import type { FunctionReturnType } from 'convex/server';
import { ArrowLeft, Trophy } from 'lucide-react';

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
import {
  hasWeekendPage,
  resolveRaceAlias,
  retiredRaceTarget,
  slugHasWeekendPage,
  weekendStatusLine,
} from '@/lib/raceWeekendPage';
import { bucketWeatherNow } from '@/lib/weatherNow';
import { racePageTitle } from '@/lib/racePageTitle';
import { isSyntheticRaceSlug } from '@grandprixpicks/shared/syntheticRaces';
import { getCircuitForRace } from '@grandprixpicks/shared/circuits';
import {
  loadRaceCircuitContent,
  type RaceCircuitContent,
} from '@/lib/circuitContent';
import {
  breadcrumbSchema,
  raceOgImageUrl,
  pageMeta,
  shareCardOgImageUrl,
  siteConfig,
  sportsEventSchema,
} from '@/lib/site';
import {
  RaceWriteupWeekendSchedule,
  type ScheduleOutcome,
} from '@/components/race-writeups/RaceWriteupWeekendSchedule';
import { TrackStory } from '@/components/race-weekend/TrackStory';
import { CircuitDrawing } from '@/components/race-weekend/CircuitDrawing';
import { WeekendStartingGrid } from '@/components/race-weekend/WeekendStartingGrid';
import { RaceVideoLinks } from '@/components/RaceVideoLinks';
import { TEMP_PREVIEW_NEWS } from './-components/TEMP-PREVIEW-news';
import { captureAnalyticsEvent } from '@/lib/analytics';
import { RaceWriteupChampionshipContext } from '@/components/race-writeups/RaceWriteupChampionshipContext';
import { PreSeasonTesting } from '@/components/race-weekend/PreSeasonTesting';
import { WeekendNewsSection } from '@/components/WeekendNewsSection';
import { getRaceWriteupPhase, isRaceWriteupLive } from '@/lib/raceWriteupPhase';
import { RaceEventPage } from './-components/RaceEventPage/RaceEventPage';
import { useRaceWeekendData } from './-hooks/useRaceWeekendData';
import { usePicksEditing } from './-hooks/usePicksEditing';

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

      // A weekend page (2027 on) also carries the weather and the news. Both
      // are keyed by slug, so they join the first wave rather than waiting
      // for the race document; both are supplementary, so a failure costs a
      // section and not the page. Only the weather query uses bucketed time.
      const weatherNow = Date.now();
      const isWeekendPageSlug = slugHasWeekendPage(params.raceSlug);
      const weekendSeason = Number(/-(\d{4})$/.exec(params.raceSlug)?.[1]);
      const [
        race,
        nextRace,
        weekendWeather,
        weekendNews,
        weekendPractice,
        weekendChampionship,
        weekendTesting,
        circuitContent,
      ] = await Promise.all([
        context.queryClient.ensureQueryData(
          routeQuery(api.races.getRaceBySlug, { slug: params.raceSlug }),
        ),
        context.queryClient.ensureQueryData(routeQuery(api.races.getNextRace)),
        isWeekendPageSlug
          ? context.queryClient
              .ensureQueryData(
                routeQuery(api.weather.getForWriteup, {
                  raceSlug: params.raceSlug,
                  now: bucketWeatherNow(weatherNow),
                }),
              )
              .catch(nonEssential)
          : null,
        isWeekendPageSlug
          ? context.queryClient
              .ensureQueryData(
                routeQuery(api.raceNews.list, { raceSlug: params.raceSlug }),
              )
              .catch(nonEssential)
          : null,
        isWeekendPageSlug
          ? context.queryClient
              .ensureQueryData(
                routeQuery(api.practiceResults.getPracticeResultsForRaceSlug, {
                  raceSlug: params.raceSlug,
                }),
              )
              .catch(nonEssential)
          : null,
        // This race's season, never the default: before round 1 the default
        // is the season that last raced, and its final table is not what a
        // 2027 weekend is being fought over.
        isWeekendPageSlug
          ? context.queryClient
              .ensureQueryData(
                routeQuery(api.f1Standings.getF1Championship, {
                  season: weekendSeason,
                }),
              )
              .catch(nonEssential)
          : null,
        // Null on every page but a season opener's, which the query decides
        // from the slug so this needs no wait for the race document.
        isWeekendPageSlug
          ? context.queryClient
              .ensureQueryData(
                routeQuery(api.preSeasonTesting.getForRaceSlug, {
                  raceSlug: params.raceSlug,
                }),
              )
              .catch(nonEssential)
          : null,
        // The writing about the circuit, and a weekend page's map, from the
        // server: in the bundle they put all 24 circuits in every visitor's
        // download (`lib/circuitContent.ts`). Keyed by slug, so first wave.
        loadRaceCircuitContent(params.raceSlug === 'abu-dhabi-2026' ? 'abu-dhabi-2027' : params.raceSlug /* TEMP-PREVIEW */).catch(nonEssential),
      ]);
      if (!race) {
        // `/races/melbourne`, `/races/albert-park`, `/races/australia`: the
        // year-less names a race answers to, 301 to the current edition.
        // Only reached on a miss, so a real slug never pays for the list.
        const target = /-\d{4}$/.test(params.raceSlug)
          ? null
          : resolveRaceAlias(
              params.raceSlug,
              await context.queryClient.ensureQueryData(
                routeQuery(api.races.listRaces, {}),
              ),
            );
        if (target) {
          throw redirect({
            to: '/races/$raceSlug',
            params: { raceSlug: target },
            statusCode: 301,
          });
        }
        throw notFound();
      }
      // A 2026 race page retires once the 2027 calendar has weekend pages:
      // it 301s to the same venue's 2027 page, or to /races when the venue
      // is gone (`docs/race-weekend-page.md`, "2026 pages"). Only a
      // pre-weekend-page race pays for the list.
      if (!hasWeekendPage(race)) {
        const retiredTo = retiredRaceTarget(
          race,
          await context.queryClient.ensureQueryData(
            routeQuery(api.races.listRaces, {}),
          ),
        );
        if (params.raceSlug === 'abu-dhabi-2026') {
          // TEMP-PREVIEW
        } else if (retiredTo === '/races') {
          throw redirect({ to: '/races', statusCode: 301 });
        }
        if (retiredTo && retiredTo !== '/races' && params.raceSlug !== 'abu-dhabi-2026') { // TEMP-PREVIEW
          throw redirect({
            to: '/races/$raceSlug',
            params: retiredTo,
            statusCode: 301,
          });
        }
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
        circuitContent,
        weekend: hasWeekendPage(race)
          ? {
              weather: weekendWeather,
              news: weekendNews,
              practice: weekendPractice,
              championship: weekendChampionship,
              testing: weekendTesting,
            }
          : null,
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
        // A weekend page asks to be indexed once its circuit piece is
        // reviewed, and not before (`docs/race-weekend-page.md`).
        ...(race && hasWeekendPage(race) && !loaderData?.circuitContent?.piece
          ? { noIndex: true }
          : {}),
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
  race: {
    name: string;
    season: number;
    slug: string;
    status: string;
    raceStartAt: number;
  },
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

  // For a race nobody has run yet: where and when, in the track's own
  // calendar day. It used to quote the 2026 circuit guides' overtaking and
  // "upset risk" verdicts, which called Albert Park the season opener in a
  // year Sakhir opens and read "upset risk is low, then sudden" for Monaco.
  const circuit = getCircuitForRace(race.slug);
  const day = new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'long',
    timeZone: circuit?.timeZone ?? 'UTC',
  }).format(race.raceStartAt);
  const venue = circuit ? ` at ${circuit.name}` : '';
  return `Pick your top 5 for the ${race.season} ${race.name}${venue} on ${day}, and the winner of every team-mate battle. Free to play.`;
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
    <div className="min-h-full">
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
    circuitContent,
    weekend,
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
  // The weekend page's news stays subscribed, so a story published while the
  // page is open appears without a reload. The loader's copy is the seed.
  const { data: liveNews } = useQuery({
    ...routeQuery(api.raceNews.list, { raceSlug }),
    enabled: weekend !== null,
  });
  const { data: livePractice } = useQuery({
    ...routeQuery(api.practiceResults.getPracticeResultsForRaceSlug, {
      raceSlug,
    }),
  });
  const { data: liveTesting } = useQuery({
    ...routeQuery(api.preSeasonTesting.getForRaceSlug, { raceSlug }),
    enabled: weekend !== null,
  });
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
    liveSnapshot,
    resultsBySession,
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
  const top5Editing = usePicksEditing();
  const h2hEditing = usePicksEditing();

  function handleSessionTabChange(nextSession: SessionType) {
    if (nextSession === selectedSession) {
      return;
    }

    // No unsaved-changes guard needed here: picks are only edited inside the
    // focus overlay, which covers the tab bar — the overlay's own close
    // confirm handles dirty state before tabs are reachable again.
    top5Editing.close();
    h2hEditing.close();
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

  const hasSprintWeekend = race?.hasSprint ?? false;

  const predictionSessionOptions = weekendSessions.map((session) => {
    const sessionData = cardData?.sessions[session] ?? null;
    const hasResults = sessionData?.hasResults ?? false;
    const isLocked = sessionData?.isLocked ?? false;
    const sessionPoints =
      (scores?.[session]?.points ?? 0) + h2hPointsBySession[session];
    const sessionPicksComplete =
      isTop5SavedForSession(session) && isH2HSavedForSession(session);
    // The viewer's own score once there is one. Everything else about a
    // session is on its row above, so it is only said to a screen reader.
    const score = hasResults && hasAnyPicks ? sessionPoints : null;
    const state = hasResults
      ? 'scored'
      : isLocked
        ? 'locked'
        : sessionPicksComplete
          ? 'picked'
          : 'open';

    const fullLabel = SESSION_LABELS[session];
    const shortLabel = hasSprintWeekend
      ? SESSION_LABELS_SHORT[session]
      : fullLabel;

    return {
      value: session,
      label: (
        <span className="flex items-baseline gap-1.5 whitespace-nowrap">
          <span aria-hidden="true">
            <span className="hidden sm:inline">{fullLabel}</span>
            <span className="sm:hidden">{shortLabel}</span>
          </span>
          <span className="sr-only">
            {fullLabel}, {score === null ? state : `${score} points`}
          </span>
          {score === null ? null : (
            <span aria-hidden="true" className="tabular-nums opacity-70">
              {score}
            </span>
          )}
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

  const sections = buildSections({
    race: currentRace,
    drivers,
    trackTimeZone,
    weather: weekend?.weather ?? null,
    news: race.slug === 'abu-dhabi-2026' ? TEMP_PREVIEW_NEWS : (weekend && (liveNews ?? weekend.news)) || null,
    now,
    championship: weekend?.championship ?? null,
    testing: liveTesting ?? weekend?.testing ?? null,
    circuitContent,
    isFinished: allEventsScored,
    winner: resultsBySession.race?.enrichedClassification?.[0]?.displayName,
    outcomes: weekendOutcomes({
      race: currentRace,
      resultsBySession,
      practice: livePractice ?? weekend?.practice ?? [],
      liveSnapshot,
    }),
  });

  return (
    <>
      <RaceEventPage
        sections={sections}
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
        liveSnapshot={liveSnapshot}
        top5Editing={top5Editing}
        h2hEditing={h2hEditing}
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

/**
 * The sections built from the route's own data (`docs/race-weekend-page.md`).
 * A race from before weekend pages has no news, weather or map; the rest is
 * the same page.
 *
 * Weather follows the write-up rule: a forecast while picks can still change,
 * the conditions each session ran in once the race is finished, and nothing
 * in between, when a forecast is stale and the record is not complete.
 */
function buildSections({
  race,
  drivers,
  trackTimeZone,
  weather,
  news,
  now,
  outcomes,
  isFinished,
  winner,
  championship,
  testing,
  circuitContent,
}: {
  winner: string | undefined;
  /** Every session has its result. */
  isFinished: boolean;
  drivers: Parameters<typeof WeekendNewsSection>[0]['drivers'];
  circuitContent: RaceCircuitContent | null;
  testing: Parameters<typeof PreSeasonTesting>[0]['testing'] | null;
  championship:
    | Parameters<typeof RaceWriteupChampionshipContext>[0]['championship']
    | null;
  race: NonNullable<ReturnType<typeof Route.useLoaderData>['race']>;
  outcomes: ScheduleOutcome[];
  trackTimeZone: string;
  weather: Parameters<typeof RaceWriteupWeekendSchedule>[0]['weather'];
  news: { items: Parameters<typeof WeekendNewsSection>[0]['items'] } | null;
  now: number;
}): Parameters<typeof RaceEventPage>[0]['sections'] {
  const phase = getRaceWriteupPhase(race, now);
  const circuit = getCircuitForRace(race.slug);
  const isOver = race.status === 'finished' || race.status === 'cancelled';
  const newsItems = news?.items ?? [];
  const showTesting = testing && !isOver;
  // Standings only in the three weeks before the race, while they are what
  // the weekend is being fought over. Outside that window the block is the
  // text consecutive rounds' pages share most (`docs/race-weekend-page.md`).
  const showChampionship =
    championship && !isOver && race.raceStartAt - now <= CHAMPIONSHIP_WINDOW_MS;
  return {
    // Once there is a podium the winner is standing on it.
    status: winner ? null : weekendStatusLine({ race, now }),
    sessions: (
      <>
        <RaceWriteupWeekendSchedule
          race={race}
          getLockAt={(session) => getRaceSessionLockAt(race, session)}
          timeZone={trackTimeZone}
          timeZoneLabel={circuit ? `${circuit.locality} time` : 'Track time'}
          weather={
            isRaceWriteupLive(phase) || phase === 'finished' ? weather : null
          }
          now={now}
          outcomes={outcomes}
          newestFirst={isFinished}
          onOpenResults={() =>
            captureAnalyticsEvent('session_results_expanded', {
              race_slug: race.slug,
            })
          }
        />
        <RaceVideoLinks raceSlug={race.slug} kind="radio" />
      </>
    ),
    startingGrid: newsItems.some((item) => item.startingGrid?.length) ? (
      <WeekendStartingGrid items={newsItems} />
    ) : null,
    news: newsItems.some((item) => !item.startingGrid?.length) ? (
      <WeekendNewsSection
        items={newsItems}
        drivers={drivers}
        storePage={race.slug}
      />
    ) : null,
    track:
      circuitContent?.piece || circuitContent?.guide ? (
        <TrackStory
          raceSlug={race.slug}
          raceName={race.name}
          piece={circuitContent.piece}
          notes={circuitContent.notes}
          guide={circuitContent.guide}
          lap={circuitContent.lap}
          corners={circuitContent.corners}
        />
      ) : null,
    picture: circuitContent?.lap ? (
      <CircuitDrawing lap={circuitContent.lap} />
    ) : null,
    context:
      showTesting || showChampionship ? (
        <>
          {/* Testing until the opener is run. After that its own result says
              more about the order than three days of unpublished fuel loads. */}
          {showTesting ? <PreSeasonTesting testing={testing} /> : null}
          {showChampionship ? (
            <RaceWriteupChampionshipContext
              championship={championship}
              venueName={circuit?.locality ?? race.name}
            />
          ) : null}
        </>
      ) : null,
  };
}

const CHAMPIONSHIP_WINDOW_MS = 21 * 24 * 60 * 60 * 1000;

const PRACTICE_START_FIELD = {
  fp1: 'fp1StartAt',
  fp2: 'fp2StartAt',
  fp3: 'fp3StartAt',
} as const;

type ResultsBySession = ReturnType<
  typeof useRaceWeekendData
>['resultsBySession'];

/**
 * The session rows' outcomes: each published session's classification,
 * practice included, and the running order of the session in progress.
 * Every input is a live subscription, so a row fills in as its result lands.
 */
function weekendOutcomes({
  race,
  resultsBySession,
  practice,
  liveSnapshot,
}: {
  race: NonNullable<ReturnType<typeof Route.useLoaderData>['race']>;
  resultsBySession: ResultsBySession;
  practice: FunctionReturnType<
    typeof api.practiceResults.getPracticeResultsForRaceSlug
  >;
  liveSnapshot: ReturnType<typeof useRaceWeekendData>['liveSnapshot'];
}): ScheduleOutcome[] {
  const outcomes: ScheduleOutcome[] = [];
  for (const result of practice) {
    const startsAt = race[PRACTICE_START_FIELD[result.sessionType]];
    if (startsAt !== undefined) {
      outcomes.push({
        startsAt,
        live: false,
        order: [...result.entries]
          .sort((a, b) => a.position - b.position)
          .map((entry) => ({
            code: entry.code,
            displayName: entry.displayName,
            team: entry.team ?? null,
            figure: practiceGapOrLap(entry),
          })),
        highlights: {
          videoId: result.highlightsVideoId,
          kind: result.sessionType,
        },
      });
    }
  }
  for (const session of getSessionsForWeekend(race.hasSprint ?? false)) {
    const result = resultsBySession[session];
    const classification = result?.enrichedClassification ?? [];
    const isLive =
      classification.length === 0 && liveSnapshot?.sessionType === session;
    const order = isLive ? (liveSnapshot?.order ?? []) : classification;
    if (order.length > 0) {
      outcomes.push({
        startsAt: getRaceSessionStartAt(race, session),
        live: isLive,
        order,
        amendment:
          result?.amendedAt != null && result.amendmentNote
            ? {
                note: result.amendmentNote,
                amendedAt: result.amendedAt,
                sourceUrl: result.amendmentSourceUrl,
              }
            : undefined,
        highlights: { videoId: result?.highlightsVideoId, kind: session },
      });
    }
  }
  return outcomes;
}
