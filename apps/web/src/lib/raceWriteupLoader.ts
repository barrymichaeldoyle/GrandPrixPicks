import { api } from '@convex-generated/api';
import type { QueryClient } from '@tanstack/react-query';
import { notFound, redirect } from '@tanstack/react-router';

import { setRaceDataCacheHeaders } from './publicPageCacheHeaders';
import { loadHeroLap } from './circuitContent';
import { retiredRaceTarget } from './raceWeekendPage';
import { routeQuery } from './routeQuery';
import { bucketWeatherNow } from './weatherNow';

/**
 * Everything a race write-up reads, in one round trip.
 *
 * Each write-up route used to carry its own copy of this: the same seven
 * queries, the same 404, the same return shape, so a fix to one (the weather
 * cache key, say) had to be made eleven times and was not always.
 *
 * `weatherNow` is the exact render time: the page derives its phase (open,
 * locked, finished) from it. Only the weather query's argument is bucketed to
 * the hour, so that query has a cache key that repeats.
 */
export async function loadRaceWriteup(
  queryClient: QueryClient,
  raceSlug: string,
) {
  await setRaceDataCacheHeaders();
  // Every write-up is a 2026 page, and those retire once the 2027 weekend
  // pages are out: 301 to the same venue's 2027 page, or to /races
  // (`docs/race-weekend-page.md`, "2026 pages"). Checked first, so a
  // redirect costs one query and not the eleven below.
  const races = await queryClient.ensureQueryData(
    routeQuery(api.races.listRaces, {}),
  );
  const listed = races.find((candidate) => candidate.slug === raceSlug);
  const retiredTo = listed ? retiredRaceTarget(listed, races) : null;
  if (retiredTo === '/races') {
    throw redirect({ to: '/races', statusCode: 301 });
  }
  if (retiredTo) {
    throw redirect({
      to: '/races/$raceSlug',
      params: retiredTo,
      statusCode: 301,
    });
  }
  const weatherNow = Date.now();
  const [
    race,
    championship,
    weather,
    news,
    season,
    practice,
    nextRace,
    consensus,
    top5,
    lap,
  ] = await Promise.all([
    queryClient.ensureQueryData(
      routeQuery(api.races.getRaceBySlug, { slug: raceSlug }),
    ),
    queryClient.ensureQueryData(
      routeQuery(api.f1Standings.getF1Championship, {}),
    ),
    queryClient.ensureQueryData(
      routeQuery(api.weather.getForWriteup, {
        raceSlug,
        now: bucketWeatherNow(weatherNow),
      }),
    ),
    queryClient.ensureQueryData(routeQuery(api.raceNews.list, { raceSlug })),
    queryClient.ensureQueryData(routeQuery(api.races.listCurrentSeason, {})),
    queryClient.ensureQueryData(
      routeQuery(api.practiceResults.getPracticeResultsForRaceSlug, {
        raceSlug,
      }),
    ),
    queryClient.ensureQueryData(routeQuery(api.races.getNextRace, {})),
    // How the field picked, and the official Top 5 it was scored against.
    // Both are what a finished write-up is an archive of, and both have to
    // be in the SSR HTML: the race page that also shows them is noindexed
    // and canonicalised here. The consensus is empty before a session locks.
    queryClient.ensureQueryData(
      routeQuery(api.consensus.getWeekendConsensusForRaceSlug, { raceSlug }),
    ),
    queryClient.ensureQueryData(
      routeQuery(api.results.getEnrichedTop5BySessionForRaceSlug, {
        raceSlug,
      }),
    ),
    // The hero's circuit outline, served rather than bundled
    // (`circuitContent.ts`).
    loadHeroLap(raceSlug),
  ]);
  if (!race) {
    throw notFound();
  }
  return {
    race,
    championship,
    weather,
    weatherNow,
    news,
    season,
    practice,
    nextRace,
    consensus,
    top5,
    lap,
  };
}

export type RaceWriteupData = Awaited<ReturnType<typeof loadRaceWriteup>>;
