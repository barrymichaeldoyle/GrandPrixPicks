import { cronJobs } from 'convex/server';

import { internal } from './_generated/api';

const crons = cronJobs();

// Source writes refresh standings immediately. This only bootstraps missing
// seasons after a deploy or calculation-version change; valid rows stay cached.
crons.interval(
  'warm missing constructor standings',
  { hours: 24 },
  internal.constructorPointsCache.warm,
  {},
);

crons.interval(
  'poll OpenF1 fallback results',
  { minutes: 5 },
  internal.openF1Results.pollDueResults,
  {},
);

crons.interval(
  'poll OpenF1 practice results',
  { minutes: 5 },
  internal.practiceResults.pollDuePracticeResults,
  {},
);

// "Season picks lock in 24 hours" (`seasonPicksLock.ts`). A no-op except in
// the hour before the reminder is due, and once per season after that.
crons.interval(
  'season picks lock reminder',
  { minutes: 15 },
  internal.seasonPicksLock.tick,
  {},
);

// Returns at once outside January to March, so it costs nothing most of the
// year. In testing season it fetches each day an hour or so after it ends.
crons.interval(
  'poll OpenF1 pre-season testing',
  { hours: 1 },
  internal.preSeasonTesting.pollPreSeasonTesting,
  {},
);

crons.interval(
  'backfill historical practice results',
  { hours: 1 },
  internal.practiceResults.backfillPracticeResults,
  {},
);

crons.interval(
  'refresh live timed classification',
  { minutes: 1 },
  internal.liveClassification.refresh,
  {},
);

// Reconcile published results against the official classification so
// post-session stewards' decisions flow through to scores automatically.
crons.interval(
  'recheck published results',
  { minutes: 30 },
  internal.resultsRecheck.runDueRechecks,
  {},
);

// MET Norway supplies cache headers, while weather.refreshWeather adds a
// slower adaptive cadence until the race is close. The hourly tick therefore
// does not imply an hourly provider request throughout the forecast window.
// The publish pings announce a result the moment it lands. Nothing announced a
// hand-edited page, so a guide or a write-up waited for an organic crawl.
// Hourly is well inside the time it takes anyone to notice a stale page, and a
// sweep with nothing to report costs one sitemap fetch.
crons.interval(
  'sweep sitemap for IndexNow',
  { hours: 1 },
  internal.indexNow.sweepSitemap,
  {},
);

crons.interval(
  'refresh race weekend weather',
  { hours: 1 },
  internal.weather.refreshWeather,
  {},
);

// The creator poll walks itself through a race weekend: predictions open, they
// close when qualifying starts, the Race Report vote opens at the flag, and the
// whole thing rolls on to the next round. Only polls that opted in are touched.
// Fifteen minutes is well inside the tolerance of every boundary it watches.
crons.interval(
  'advance creator polls',
  { minutes: 15 },
  internal.creatorPolls.advanceScheduledPolls,
  {},
);

// Once the final round is scored and three hours have passed, every player
// who scored this season is pointed at their recap. The campaign key makes it
// fire once per season, so the interval only sets how late it can be.
crons.interval(
  'announce season recap',
  { hours: 1 },
  internal.seasonWrapUp.announceIfDue,
  {},
);

crons.interval(
  'deliver notifications',
  { minutes: 1 },
  internal.notificationDelivery.dispatchDue,
  {},
);

crons.interval(
  'discover approved news feeds',
  { minutes: 30 },
  internal.newsPipeline.pollDue,
  {},
);
crons.interval(
  'queue news review batches',
  { minutes: 30 },
  internal.newsPipeline.queueBatch,
  {},
);

// The "Registered players" tile on the TRMNL PostHog dashboard. It charts one
// point per UTC day, so the snapshot lands just after midnight: a later time
// would leave today's point, the tile's headline, at zero until it ran.
crons.cron(
  'report site totals to PostHog',
  '5 0 * * *',
  internal.siteTotals.reportToPostHog,
  {},
);

crons.interval(
  'reconcile official YouTube uploads',
  { hours: 6 },
  internal.youtubeUploads.reconcile,
  {},
);
// F1 Store products for the affiliate store pages. Prices and stock move
// daily at most; four runs a day keeps a sold-out item off the page.
crons.interval(
  'sync F1 Store products',
  { hours: 6 },
  internal.storeProducts.sync,
  {},
);

// Session results go out as @GrandPrixPicks on X within minutes of being
// published. The scan is idempotent (one post per race and session), so the
// interval only sets how late a post can be.
crons.interval(
  'post published results to X',
  { minutes: 5 },
  internal.socialPosts.postPublishedResults,
  {},
);

// The safety net under news API webhooks. A story change books its own
// delivery seconds later (`scheduleWebhookDrain`); this catches one that was
// lost or crashed. With nothing pending it reads two index entries per
// endpoint and sends nothing, and with no endpoints it reads one.
crons.interval(
  'deliver news API webhooks',
  { minutes: 15 },
  internal.newsApiWebhooks.drain,
  {},
);

export default crons;
