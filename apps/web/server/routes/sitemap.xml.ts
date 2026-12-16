import { api } from '@convex-generated/api';

import { captureServerException, startServerSpan } from '../lib/sentry';
import { listGuideMeta } from '../../src/lib/guideMeta';
import {
  CALENDAR_2027_REVIEWED_AT,
  LINE_UP_2027_REVIEWED_AT,
} from '../../src/lib/reviewedDates';
import { listRaceWriteups, getRaceWriteup } from '../../src/lib/raceWriteups';
import { hasWeekendPage } from '../../src/lib/raceWeekendPage';
import {
  isWeekendPageIndexable,
  weekendContentReviewedAt,
} from '../../src/lib/raceWeekendIndexing';
import { siteConfig } from '../../src/lib/site';
import { getServerConvexClient } from '../lib/convex';

type RouteEvent = {
  req: Request;
};

type SitemapEntry = {
  changefreq: 'daily' | 'weekly' | 'monthly';
  lastmod?: string;
  loc: string;
  priority: string;
};

/**
 * `lastmod` is given only where a real date exists to give.
 *
 * Races carry `race.updatedAt`, and guides now carry their own publication and
 * revision dates. Everything else — the policies, the index pages, the live
 * data pages — deliberately ships without one. A build timestamp was the
 * tempting fill-in and is the wrong answer: it would tell Google every page on
 * the site was rewritten on every deploy, and an inaccurate `lastmod` is
 * exactly the signal Google stops trusting. No date beats a wrong date.
 */
const staticEntries: SitemapEntry[] = [
  {
    loc: `${siteConfig.url}/`,
    changefreq: 'weekly',
    priority: '1.0',
  },
  {
    loc: `${siteConfig.url}/races`,
    changefreq: 'daily',
    priority: '0.9',
  },
  {
    loc: `${siteConfig.url}/how-to-play`,
    changefreq: 'monthly',
    priority: '0.8',
  },
  {
    loc: `${siteConfig.url}/guides`,
    changefreq: 'monthly',
    priority: '0.8',
  },
  // Real dates, from the guide entries themselves.
  ...listGuideMeta().map((guide) => ({
    loc: `${siteConfig.url}/guides/${guide.slug}`,
    changefreq: 'monthly' as const,
    lastmod: new Date(guide.updatedAt ?? guide.publishedAt).toISOString(),
    priority: '0.7',
  })),
  {
    loc: `${siteConfig.url}/about`,
    changefreq: 'monthly',
    priority: '0.7',
  },
  {
    loc: `${siteConfig.url}/results-policy`,
    changefreq: 'monthly',
    priority: '0.8',
  },
  {
    loc: `${siteConfig.url}/leaderboard`,
    changefreq: 'daily',
    priority: '0.8',
  },
  {
    loc: `${siteConfig.url}/f1-team-mate-battles`,
    changefreq: 'weekly',
    priority: '0.8',
  },
  {
    // Always describes the next round, so its content genuinely turns over
    // every week or two. Priority matches `/races` because it is the other
    // half of the same job: the calendar lists the season, this one names the
    // round you can still pick.
    loc: `${siteConfig.url}/f1-predictions-this-weekend`,
    changefreq: 'daily',
    priority: '0.9',
  },
  // The write-up registry also drives in-app links and each page's reviewed
  // stamp, so adding or revising one cannot leave the sitemap behind.
  ...listRaceWriteups().map((writeup): SitemapEntry => ({
    loc: `${siteConfig.url}${writeup.to}`,
    changefreq: 'daily',
    lastmod: new Date(writeup.reviewedAt).toISOString(),
    priority: '0.8',
  })),
  {
    loc: `${siteConfig.url}/f1-standings`,
    changefreq: 'daily',
    priority: '0.8',
  },
  {
    loc: `${siteConfig.url}/f1-qualifying-standings`,
    changefreq: 'daily',
    priority: '0.7',
  },
  {
    // Reviewed by hand rather than generated, so a weekly changefreq is a
    // promise we can keep. `lastmod` comes from the data file's own reviewed
    // date, so an amended round cannot be edited in without the sitemap
    // saying so.
    loc: `${siteConfig.url}/f1-2027-calendar`,
    changefreq: 'weekly',
    lastmod: new Date(CALENDAR_2027_REVIEWED_AT).toISOString(),
    priority: '0.6',
  },
  {
    // `lastmod` comes from the data file's own reviewed date, so a seat
    // announcement cannot be edited in without the sitemap saying so.
    loc: `${siteConfig.url}/f1-2027-driver-line-up`,
    changefreq: 'weekly',
    lastmod: new Date(LINE_UP_2027_REVIEWED_AT).toISOString(),
    priority: '0.7',
  },
  {
    loc: `${siteConfig.url}/leagues`,
    changefreq: 'weekly',
    priority: '0.7',
  },
  {
    // The TRMNL directory's "learn more" link lands here.
    loc: `${siteConfig.url}/trmnl`,
    changefreq: 'monthly',
    priority: '0.5',
  },
  {
    // The news API's description and waiting list (`docs/news-api.md`).
    loc: `${siteConfig.url}/f1-news-api`,
    changefreq: 'monthly',
    priority: '0.5',
  },
  {
    loc: `${siteConfig.url}/terms`,
    changefreq: 'monthly',
    priority: '0.6',
  },
  {
    loc: `${siteConfig.url}/privacy`,
    changefreq: 'monthly',
    priority: '0.6',
  },
];

const SITEMAP_FETCH_RETRY_COUNT = 5;
const SITEMAP_FETCH_RETRY_DELAY_MS = 500;

function escapeXml(value: string) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function toIsoDate(timestamp: number | undefined) {
  if (timestamp === undefined) {
    return undefined;
  }
  return new Date(timestamp).toISOString();
}

function renderSitemap(entries: SitemapEntry[]) {
  const urls = entries
    .map((entry) => {
      const lastmod = entry.lastmod
        ? `<lastmod>${entry.lastmod}</lastmod>`
        : '';
      return [
        '  <url>',
        `    <loc>${escapeXml(entry.loc)}</loc>`,
        lastmod ? `    ${lastmod}` : null,
        `    <changefreq>${entry.changefreq}</changefreq>`,
        `    <priority>${entry.priority}</priority>`,
        '  </url>',
      ]
        .filter(Boolean)
        .join('\n');
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
}

function delay(ms: number) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

/**
 * When a race page's content last changed: the latest session already run,
 * since each one publishes a result, or when the race was created if none has.
 *
 * It was `updatedAt`, which any write to the row moves. A bulk patch on
 * 2026-10-01 gave all twelve race URLs the same lastmod, and a lastmod that
 * moves for writes nobody can see teaches a crawler to ignore it.
 */
export function raceContentChangedAt(
  race: {
    sprintQualiStartAt?: number;
    sprintStartAt?: number;
    qualiStartAt?: number;
    raceStartAt: number;
    _creationTime: number;
  },
  now: number,
): number {
  const sessionsRun = [
    race.sprintQualiStartAt,
    race.sprintStartAt,
    race.qualiStartAt,
    race.raceStartAt,
  ].filter(
    (startAt): startAt is number => startAt !== undefined && startAt <= now,
  );
  return sessionsRun.length > 0 ? Math.max(...sessionsRun) : race._creationTime;
}

async function loadRaceEntries() {
  const convex = getServerConvexClient();

  let lastError: unknown;

  for (let attempt = 1; attempt <= SITEMAP_FETCH_RETRY_COUNT; attempt += 1) {
    try {
      const races = await convex.query(api.races.listRaces, {});
      const liveRaces = races.filter((race) => race.status !== 'cancelled');
      return liveRaces
        .sort((a, b) => a.round - b.round)
        .flatMap((race) => {
          const lastmod = toIsoDate(
            Math.max(
              raceContentChangedAt(race, Date.now()),
              (hasWeekendPage(race) && weekendContentReviewedAt(race.slug)) ||
                0,
            ),
          );
          // A race with an editorial write-up canonicalises to it, so listing
          // the race URL here would ask Google to index a page that points
          // somewhere else.
          //
          // The practice pages used to be listed beside these. They are 301s
          // now: thirteen URLs of free-practice classification and nothing
          // else, which never once appeared in a search result and took 8
          // pageviews from 3 people in 60 days. See `races/$raceSlug/practice`.
          //
          // A race weekend page (2027 on) is listed once its circuit piece is
          // reviewed: before that it is `noindex` (`docs/race-weekend-page.md`).
          const unlisted = hasWeekendPage(race)
            ? !isWeekendPageIndexable(race.slug)
            : getRaceWriteup(race.slug) !== null;
          const entries: SitemapEntry[] = unlisted
            ? []
            : [
                {
                  loc: `${siteConfig.url}/races/${race.slug}`,
                  changefreq: 'daily' as const,
                  lastmod,
                  priority: '0.8',
                },
              ];
          return entries;
        });
    } catch (error) {
      lastError = error;
      if (attempt < SITEMAP_FETCH_RETRY_COUNT) {
        await delay(SITEMAP_FETCH_RETRY_DELAY_MS);
      }
    }
  }

  throw lastError;
}

export default async function handler(_event: RouteEvent) {
  try {
    const raceEntries = await startServerSpan(
      { name: 'sitemap.loadRaceEntries' },
      loadRaceEntries,
    );

    return new Response(renderSitemap([...staticEntries, ...raceEntries]), {
      headers: {
        'cache-control': 'public, max-age=3600',
        'content-type': 'application/xml; charset=utf-8',
      },
    });
  } catch (error) {
    captureServerException(error, { name: 'sitemap.generate' });
    console.error('[sitemap] generation_failed_falling_back_to_static', {
      message: error instanceof Error ? error.message : 'unknown_error',
    });
    // Only the static pages: everything race-derived depends on the data
    // that just failed to load, and omitting a page costs a crawl cycle where
    // advertising one that should not be listed costs trust.
    return new Response(renderSitemap(staticEntries), {
      headers: {
        'cache-control': 'public, max-age=300',
        'content-type': 'application/xml; charset=utf-8',
      },
    });
  }
}
