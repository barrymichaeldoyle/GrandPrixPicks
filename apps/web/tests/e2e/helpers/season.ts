import { ConvexHttpClient } from 'convex/browser';
import { anyApi } from 'convex/server';

import { ensureE2EEnvLoaded } from './env.ts';

/**
 * Whether the deployment under test has a race open for picks.
 *
 * Between the last race of one season and the seeding of the next there is
 * none: the landing page has no picker and the calendar names no next race.
 * That is the app working, so specs that need an open weekend skip on this
 * answer instead of failing for the whole winter. They start running again by
 * themselves once the next season's races are seeded.
 *
 * Asked of the backend, not read off the page, on purpose. "The page shows no
 * picker" is also what a broken landing page looks like, and a spec that
 * skipped on that would skip the very defect it exists to catch.
 */
export async function hasRaceOpenForPicks(): Promise<boolean> {
  ensureE2EEnvLoaded();
  // A run against an external site (the production smoke) must say which
  // backend that site reads: `.env.local` names the dev deployment, and asking
  // dev about production's calendar would answer the wrong question.
  const url = process.env.PLAYWRIGHT_BASE_URL
    ? process.env.E2E_CONVEX_URL
    : (process.env.E2E_CONVEX_URL ?? process.env.VITE_CONVEX_URL);
  if (!url) {
    throw new Error(
      process.env.PLAYWRIGHT_BASE_URL
        ? 'Set E2E_CONVEX_URL to the Convex deployment behind PLAYWRIGHT_BASE_URL.'
        : 'Set VITE_CONVEX_URL (or E2E_CONVEX_URL) so the spec can ask whether a race is open.',
    );
  }
  const client = new ConvexHttpClient(url);
  const nextRace: unknown = await client.query(anyApi.races.getNextRace, {});
  return nextRace !== null;
}

export const OFF_SEASON_SKIP_REASON =
  'Off season: no race is open for picks on this deployment.';
