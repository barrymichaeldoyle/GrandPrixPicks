/**
 * Pages that no longer exist, and where each one 301s.
 *
 * The 2026 race write-ups retired on 2026-12-19 to the same venue's 2027
 * weekend page (`docs/race-weekend-page.md`, "2026 pages"); their routes are
 * gone, so the redirect lives here rather than in a route. The 2026 race
 * pages themselves still exist as data and redirect from the race route
 * (`retiredRaceTarget`).
 *
 * The guides with no search impressions retired the same day, along with the
 * `/guides` index once the points guide was the only one left. The three
 * guides retired on 2026-09-08 moved here from their route.
 */
const RETIRED_PAGES: Readonly<Record<string, string>> = {
  '/f1-2026-italian-grand-prix-predictions': '/races/italy-2027',
  '/f1-2026-bahrain-grand-prix-predictions': '/races/bahrain-2027',
  '/f1-2026-singapore-grand-prix-predictions': '/races/singapore-2027',
  '/f1-2026-azerbaijan-grand-prix-predictions': '/races/azerbaijan-2027',
  '/f1-2026-united-states-grand-prix-predictions': '/races/usa-2027',
  '/f1-2026-mexico-city-grand-prix-predictions': '/races/mexico-2027',
  '/f1-2026-sao-paulo-grand-prix-predictions': '/races/brazil-2027',
  '/f1-2026-las-vegas-grand-prix-predictions': '/races/las-vegas-2027',
  '/f1-2026-qatar-grand-prix-predictions': '/races/qatar-2027',
  '/f1-2026-abu-dhabi-grand-prix-predictions': '/races/abu-dhabi-2027',
  '/f1-2026-madrid-grand-prix-predictions': '/races/spain-2027',
  '/guides': '/guides/f1-points-system-explained',
  '/guides/f1-2027-haas-second-seat': '/f1-2027-driver-line-up',
  '/guides/f1-race-weekend-format': '/how-to-play',
  '/guides/f1-half-points-races': '/how-to-play',
  '/guides/f1-sprint-weekends-explained': '/how-to-play',
  '/guides/how-to-predict-f1-top-five': '/how-to-play',
};

/** The 301 target for a retired path, keeping the query string, or null. */
export function retiredPageRedirect(url: URL): string | null {
  const path =
    url.pathname.length > 1 ? url.pathname.replace(/\/$/, '') : url.pathname;
  const target = RETIRED_PAGES[path];
  return target ? `${target}${url.search}` : null;
}

/** Every retired path, for the sitemap test. */
export function listRetiredPaths(): string[] {
  return Object.keys(RETIRED_PAGES);
}
