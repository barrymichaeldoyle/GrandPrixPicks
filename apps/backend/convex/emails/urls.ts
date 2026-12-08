import { seasonRecapPath } from '@grandprixpicks/shared/seasonRecap';

function withCampaign(url: URL, campaign: string) {
  url.searchParams.set('utm_source', 'email');
  url.searchParams.set('utm_medium', 'email');
  url.searchParams.set('utm_campaign', campaign);
  return url.toString();
}

export function buildRaceEmailUrl(params: {
  appUrl: string;
  raceSlug: string;
  campaign: string;
}) {
  return withCampaign(
    new URL(`/races/${params.raceSlug}`, params.appUrl),
    params.campaign,
  );
}

/**
 * Where a "how did I do" email lands.
 *
 * Results emails used to open the race page, which answers a different
 * question: it shows what the session did, and buries where that left *you*
 * under the picks UI for a weekend you have already played. The score only
 * means something next to everyone else's, so send the reader to the weekend
 * standings for that round instead, scoped with `raceId` so it reads the round
 * the email is about rather than whichever weekend is current by the time the
 * mail is opened.
 *
 * The race page keeps the traffic it is actually right for: every remaining
 * "go and pick" CTA still points there (see `buildRaceEmailUrl`).
 */
export function buildWeekendLeaderboardEmailUrl(params: {
  appUrl: string;
  raceId: string;
  campaign: string;
}) {
  const url = new URL('/leaderboard', params.appUrl);
  url.searchParams.set('time', 'weekend');
  url.searchParams.set('raceId', params.raceId);
  return withCampaign(url, params.campaign);
}

/** A race write-up, for the mail that leads with the weekend's news. */
export function buildWriteupEmailUrl(params: {
  appUrl: string;
  path: string;
  campaign: string;
}) {
  return withCampaign(new URL(params.path, params.appUrl), params.campaign);
}

/** A player's season recap, the destination of the season-end mail. */
export function buildSeasonRecapEmailUrl(params: {
  appUrl: string;
  username: string;
  campaign: string;
}) {
  return withCampaign(
    new URL(seasonRecapPath(params.username), params.appUrl),
    params.campaign,
  );
}

/**
 * The dashboard, where a signed-in player makes their season picks
 * (`DashboardSeasonPicksCard`). Signed out, the same URL is the landing page.
 */
export function buildDashboardEmailUrl(params: {
  appUrl: string;
  campaign: string;
}) {
  return withCampaign(new URL('/', params.appUrl), params.campaign);
}

/** The default picks editor in `/settings` (`DefaultPicksSection`). */
export function buildDefaultPicksEmailUrl(params: {
  appUrl: string;
  campaign: string;
}) {
  // The fragment in the path, not `url.hash =`: React Native's URL (the
  // mobile app typechecks this module through the API types) has a read-only
  // `hash`.
  return withCampaign(
    new URL('/settings#default-picks', params.appUrl),
    params.campaign,
  );
}

/**
 * Subscribe links for the pick-lock calendar (web `lib/locksCalendar.ts`,
 * served at `/calendar/picks.ics`). Apple Mail opens `webcal:` as a
 * subscription; Google needs its own subscribe URL.
 */
export function buildCalendarLinks(appUrl: string) {
  const webcal = new URL('/calendar/picks.ics', appUrl)
    .toString()
    .replace(/^https?:/, 'webcal:');
  return {
    apple: webcal,
    google: `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcal)}`,
  };
}
