# Search strategy and Search Console log

This is the experiment log for organic search. Record a baseline before a
change, keep the change set small, and add the outcome after Google has had time
to recrawl. A seven-day check is useful for leading indicators; avoid declaring
a ranking experiment won or lost from one week of low-volume data.

## Baseline — 2026-08-24

Search Console data was updated on 2026-08-24 for performance (through
2026-08-22) and 2026-08-21 for indexing.

### Performance

The three-month report currently contains roughly one month of data
(2026-07-23–2026-08-22):

| Metric           | Baseline |
| ---------------- | -------: |
| Clicks           |       17 |
| Impressions      |    1,110 |
| CTR              |     1.5% |
| Average position |     33.1 |

Search Console Insights' last-28-day comparison reports 15 clicks (+650%) and
1,060 impressions (+1,929%). The growth is real, but the absolute sample is too
small to optimize around percentages alone.

Top queries shown in the Performance report:

| Query                  | Clicks | Impressions |
| ---------------------- | -----: | ----------: |
| f1 picks               |      1 |          37 |
| grand prediction       |      1 |           4 |
| f1 standings           |      0 |          34 |
| gp prediction          |      0 |          26 |
| formula 1 picks        |      0 |          25 |
| gp picks               |      0 |          14 |
| f1 predictions         |      0 |          14 |
| grand pick             |      0 |          13 |
| formula 1 standings    |      0 |          13 |
| grand prix predictions |      0 |           6 |

Top pages shown in the Performance report:

| Page                                 | Clicks | Impressions | Observed CTR |
| ------------------------------------ | -----: | ----------: | -----------: |
| `/`                                  |     11 |         265 |         4.2% |
| `/races/netherlands-2026`            |      5 |         321 |         1.6% |
| `/about`                             |      1 |          12 |         8.3% |
| `/f1-standings`                      |      0 |         144 |           0% |
| `/guides/f1-points-system-explained` |      0 |          90 |           0% |
| `/races`                             |      0 |          53 |           0% |
| `/guides/f1-race-weekend-format`     |      0 |          42 |           0% |
| `/f1-teammate-battles`               |      0 |          26 |           0% |
| `/leaderboard`                       |      0 |          18 |           0% |
| `/how-to-play`                       |      0 |          15 |           0% |

The homepage and Dutch Grand Prix page account for 16 of 17 clicks. Discovery
is broadening, but most pages are still ranking too low for CTR alone to be a
useful diagnosis.

### Indexing

| Status      | Pages |
| ----------- | ----: |
| Indexed     |    75 |
| Not indexed |    84 |

The 84 exclusions comprise 27 intentional `noindex` URLs, 27 alternate
canonicals, five 404s, four redirects, 13 discovered but not indexed, and eight
crawled but not indexed. The first four categories are not automatically
problems; review their example URLs before attempting to reduce the headline
count.

The 13 discovered-but-not-indexed examples visible in Search Console include
`/circuits`, circuit guides for Barcelona, Marina Bay, Miami, Monaco and
Silverstone, `/f1-2027-calendar`, practice pages, and older 2026 race pages.
They have no recorded crawl yet.

The “page indexed without content” example is
`https://clerk.grandprixpicks.com/`, not an application page. The managed Clerk
host currently returns `X-Robots-Tag: noindex, nofollow`. A new Search Console
validation was started on 2026-08-24 so Google can recrawl and remove it from
the index.

The five reported 404s are `https://t.grandprixpicks.com/`, the literal route
templates `/races/$raceSlug/`, `/p/$username/followers`, and
`/p/$username/following`, plus the absent `/races/saudi-arabia-2026`. None is a
current canonical application URL or present in the sitemap. They should remain
404s unless a real replacement URL is introduced; redirecting arbitrary or
template URLs would give crawlers a false signal.

## Strategy for the next review period

### 1. Consolidate the topic Google is already recognizing

Treat “F1 picks / F1 predictions” as the primary acquisition cluster. Keep the
homepage as the game-intent landing page and strengthen relevant internal links
to it from race, how-to-play, and guide pages. Race pages should target the
specific Grand Prix prediction intent rather than compete with the homepage for
the generic term.

Do not create thin pages for every query variation (`gp picks`, `formula 1
picks`, etc.). Use those natural variants in useful body copy and headings
where they fit.

### 2. Work the highest-impression non-click opportunities

Prioritize, in order:

1. `/f1-standings`: confirm that its live title/snippet clearly promises current
   2026 driver and constructor standings and that it is updated immediately
   after races. Its 144 impressions and the standings queries are the clearest
   non-click opportunity.
2. `/guides/f1-points-system-explained`: answer the core question immediately,
   keep the visible updated date accurate, and link contextually to standings
   and the prediction game.
3. `/races/netherlands-2026`: preserve what is working, but make the snippet and
   opening copy time-aware as the event moves from upcoming predictions to
   results/recap. Avoid changing both title and main content at once.

At current average position (33.1), content relevance and internal authority
are the main constraint. A global title rewrite is not justified by this data.

### 3. Improve crawl paths before requesting indexing

Ensure `/circuits` is linked from stable site navigation or another strong
index page and that circuit pages are linked with descriptive anchor text from
the circuit index and relevant race pages. Do the same for practice pages only
if they provide durable standalone value. If a practice page is thin or useful
only briefly, remove it from the sitemap or canonicalize/noindex it deliberately
rather than trying to force indexing.

After deployment, inspect `/circuits`, one representative circuit URL, and
`/f1-2027-calendar` in Search Console. Request indexing for these representative
pages only after confirming a 200 response, self-canonical, indexable robots
directive, meaningful server-rendered content, and internal links. Then start
validation for the affected indexing issue.

### 4. Resolve the concrete coverage anomalies

Identify the example behind “page indexed without content.” Review the five 404
examples against the sitemap and internal links. Leave expected `noindex`,
canonical, and redirect exclusions alone.

## Experiment record

Add one row per deployed change. Use the deploy date, not the coding date.

| Deploy date | Pages                                             | Hypothesis                                                                                                                          | Exact change                                                                                                                                                                  | Review date                       | Outcome                                                                                     |
| ----------- | ------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------- | ------------------------------------------------------------------------------------------- |
| 2026-08-24  | `/f1-standings`                                   | A direct query-first title earns clicks and moves standings queries upward                                                          | Changed title from “2026 F1 Championship Standings \| Grand Prix Picks” to “2026 F1 Standings: Drivers & Constructors”; added a contextual link to the points guide           | +7 days and +28 days after deploy | Position 61.4 over the 28 days to 2026-09-06; clicks not measurable from the warehouse sync |
| 2026-08-24  | `/circuits` and selected circuit pages            | Strong crawlable internal links cause Google to crawl the discovered URLs                                                           | Added a contextual circuit-index link from `/races`; existing race-to-circuit links, footer link, all-round SSR links and sitemap filtering remain in place                   | +7 days and +28 days after deploy | Crawled and indexed: 14 circuit pages now draw impressions, at positions 62–84              |
| 2026-08-24  | `/` and prediction guides                         | A coherent F1-predictions topic cluster improves discovery and sends informational visitors into the playable flow                  | Added homepage links to standings, points and Top 5 strategy; points and Top 5 guides now link back to the picker; How to Play CTA now opens the picker                       | +7 days and +28 days after deploy | No click effect; the cluster ranks but does not place                                       |
| 2026-08-24  | `/guides/f1-points-system-explained`              | A direct first-sentence answer better satisfies points-system intent                                                                | Opened with the complete 25–1 scoring sequence and recorded `dateModified` as 2026-08-24                                                                                      | +7 days and +28 days after deploy | 250 impressions at position 57.6, unmoved                                                   |
| 2026-08-24  | `/circuits/monza` and `/races/italy-2026`         | A current, useful Monza guide captures growing Italian Grand Prix research demand and leads readers toward predictions              | Updated the shared guide with official circuit dimensions, the 2024 resurfacing and kerb changes, clearer overtaking guidance, and prediction factors beyond engine power     | +7 days and +28 days after deploy | No position movement through the Monza weekend itself                                       |
| 2026-09-04  | `/` and `/f1-2026-italian-grand-prix-predictions` | A homepage link during race week improves discovery of the current editorial prediction guide                                       | Added the registered next-race write-up callout after the public picker; it renders only when the current race has a write-up and automatically follows the write-up registry | +7 days and +28 days after deploy | Write-up drew 5 impressions in its own race week, position 38.4                             |
| 2026-09-03  | `/circuits/madring` and `/races/spain-2026`       | A substantive guide to an unfamiliar new circuit captures Madrid F1 research demand before the inaugural race                       | Replaced the provisional Madring copy with confirmed dimensions, circuit sections, likely overtaking zones and first-race prediction signals while preserving unknowns        | +7 days and +28 days after deploy | Too early; 2 impressions so far                                                             |
| 2026-09-06  | `/f1-2026-italian-grand-prix-predictions`         | An archive that shows the result and how players called it holds a fact no other site has, and gives the page a reason to be linked | Finished write-up now renders the official top five per session and the aggregated player consensus beside it, both server-rendered, and links forward to the next round      | +7 days and +28 days after deploy | Pending                                                                                     |

### Implementation note — 2026-08-24

The Dutch Grand Prix requirement needed no new code. Race metadata already
switches automatically from “Predictions” and pick-focused copy to “Results”
and result-focused copy when the race status becomes `finished`. Keeping this
logic avoids a Netherlands-only exception and applies the same lifecycle to
every race.

## Weekly review checklist

Use identical Search Console filters each time: Web search, compare the latest
seven complete days with the previous seven, and also retain a 28-day view to
reduce daily noise.

- Record total clicks, impressions, CTR, and average position.
- Record page-level clicks, impressions, CTR, and position for each changed URL.
- Record query-level metrics for `f1 picks`, `f1 predictions`, `f1 standings`,
  `formula 1 standings`, and any page-specific race query.
- Note whether changed pages were crawled after deployment; do not attribute a
  result to a change Google has not crawled.
- Recheck indexed, discovered-not-indexed, crawled-not-indexed, 404, and
  indexed-without-content counts and examples.
- Annotate race-week timing, deployments, major content releases, and unusual
  referral activity. F1 demand is event-driven, so raw week-over-week traffic
  is not a clean causal measure.
- Decide: keep, iterate, revert, or wait. At this traffic level, default to
  waiting for the 28-day read unless there is a technical regression.

### Checkpoint 2026-09-06

The 2026-08-31 leading-indicator review was missed. This one covers the 28 days
to 2026-09-06.

**Source caveat, read this first.** These numbers come from the Search Console
tables in the PostHog warehouse
(`googlesearchconsole.search_analytics_by_query_page`), not from the console
itself, and **that sync's `clicks` column is not trustworthy**. The table spans
2026-07-23 to 2026-09-03 and records **2 clicks in its entire history**, while
the 2026-09-01 console read in this log recorded 17 clicks in 28 days and
PostHog's own first-party analytics counted 11 visitors referred by google.com
over the same window. Impressions, positions and the query/page split look
consistent with the console reads and are used below; **the click figures in
this table are treated as missing, not as zero.** Confirm clicks in the console
before acting on them.

| Metric       | 28 days to 2026-09-06      |
| ------------ | -------------------------- |
| Impressions  | 1,270                      |
| Clicks       | not measurable (see above) |
| Avg position | ~60                        |

Weekly impressions over the period: 23, 37, 149, 65, 201, 395, 608. Average
position across those same weeks: 23.3, 23.5, 57.2, 49.2, 60.9, 60.5, 60.1.

Read: visibility grew roughly 26x while average position sat flat within a
point for six weeks, because the pages driving the growth entered around
position 60 and stayed there. The impressions are almost entirely head terms
owned by established publications: `f1 driver standings` (107 impressions,
position 63.8), `f1 standings` (103, 62.6), `f1 points system` (47, 55.4). The
one term ranking anywhere useful is `gp prediction` at position 18.1, on 10
impressions.

First-party traffic the same 28 days, which does not depend on the sync above:
**109 unique visitors**, 347 sessions. By channel, Direct 57, Email 24, Organic
Search 22, Referral 13, Organic Social 8. Referring domains: google.com 11,
bing.com 5, t.co 5, duckduckgo 3, reddit 3. Most of it is existing players
arriving from our own notification emails, so acquisition from search is very
small in absolute terms whatever the exact click count.

Decision: stop treating page count as the lever. Five race write-ups shipped
since the last review and average position did not move a point; the Monza
write-up drew 5 impressions in its own race week. The constraint is authority
and distribution, and the asset that supports both is aggregated player
consensus, which no other site can publish. That is now on the finished Monza
write-up beside the official result.

Do not write a sixth guide or a page that duplicates a template. See
`seo-content-policy.md`.

### Checkpoint 2026-10-13

Read from the Search Console UI, not the PostHog sync, so clicks are real. The
2026-09-21 checkpoint was recorded only in project notes: 47 clicks, 3.59K
impressions, position 35.2 over 28 days.

| Metric       | 28 days to 2026-10-13 |
| ------------ | --------------------- |
| Clicks       | 146                   |
| Impressions  | 4.4K                  |
| CTR          | 3.3%                  |
| Avg position | 17.3                  |

| Page                                         | Clicks | Impr | CTR   | Position |
| -------------------------------------------- | ------ | ---- | ----- | -------- |
| `/`                                          | 40     | 716  | 5.6%  | 10.5     |
| `/f1-2026-azerbaijan-grand-prix-predictions` | 37     | 553  | 6.7%  | 8.1      |
| `/f1-2026-bahrain-grand-prix-predictions`    | 24     | 338  | 7.1%  | 8.1      |
| `/f1-predictions-this-weekend`               | 20     | 468  | 4.3%  | 13.9     |
| `/leaderboard`                               | 12     | 62   | 19.4% | 6.1      |
| `/f1-2026-singapore-grand-prix-predictions`  | 6      | 173  | 3.5%  | 9.4      |
| `/f1-team-mate-battles`                      | 1      | 212  | 0.5%  | 6.6      |
| `/results-policy`                            | 2      | 117  | 1.7%  | 6.8      |
| `/f1-2027-driver-line-up`                    | 0      | 200  | 0%    | 11.0     |
| `/guides/f1-points-system-explained`         | 0      | 728  | 0%    | 41.6     |
| `/f1-standings`                              | 0      | 357  | 0%    | 34.0     |

Queries: `f1 predictions this weekend` 7.9, `free f1 predictions this weekend`
5.0, `f1 picks` 14.6 (45.2 on 2026-09-01). `f1 predictions` 97 impressions at
21.9 with no clicks. `h2h f1 meaning` 48 impressions at 4.6 with no clicks.

Indexing: 50 indexed, 139 not. The noindex group (50) is profiles and the
race pages that canonicalise to their write-ups, as intended. The Mexico City,
São Paulo and Las Vegas write-ups were "Discovered, currently not indexed",
never crawled twelve days after publishing. The 404s are template URLs found in
June and July (`/races/$raceSlug/`, `/p/$username/followers`); prod no longer
emits them.

Changes made the same day:

- Every write-up from Austin on links the following round's write-up
  (`RaceWriteupNextRound` with `followingRound`), so the crawled write-up leads
  to the uncrawled one.
- `/f1-team-mate-battles` title adds "(H2H)" and the description opens by
  saying what H2H means.
- Indexing requested by hand for Mexico City and São Paulo. Both inspected as
  "URL is on Google" within the hour (Mexico City crawled 14:09). São Paulo
  had shown "Referring page: None detected" before the request.

Decision: wait. Re-read the write-up indexing status and the H2H page CTR at
the next checkpoint.

## 2026-10-26: checkpoint after Austin

Search Console, 7 days to 24 October: 48 clicks, 1.74K impressions, 2.8% CTR,
average position 18.1.

| Page                                            | Clicks | Impr | CTR  | Position |
| ----------------------------------------------- | ------ | ---- | ---- | -------- |
| `/f1-2026-united-states-grand-prix-predictions` | 35     | 607  | 5.8% | 8.4      |
| `/`                                             | 4      | 198  | 2%   | 12.5     |
| `/f1-predictions-this-weekend`                  | 3      | 53   | 5.7% | 7.4      |
| `/f1-2026-mexico-city-grand-prix-predictions`   | 3      | 34   | 8.8% | 7.0      |
| `/guides/f1-points-system-explained`            | 1      | 348  | 0.3% | 39.3     |
| `/f1-2027-driver-line-up`                       | 1      | 20   | 5%   | 22.3     |
| `/f1-qualifying-standings`                      | 1      | 16   | 6.2% | 8.1      |
| `/f1-standings`                                 | 0      | 141  | 0%   | 32.7     |
| `/f1-team-mate-battles`                         | 0      | 123  | 0%   | 6.9      |
| `/f1-2027-calendar`                             | 0      | 51   | 0%   | 30.9     |

- Mexico City is indexed and in the top ten (7.0) six days before its race,
  with the click rate the Baku and Bahrain write-ups had in race week.
- `/f1-team-mate-battles`: the "(H2H)" title did not move it. Position 6.9,
  123 impressions, no clicks.
- Indexing: Qatar, Abu Dhabi and São Paulo are "URL is on Google". Las Vegas
  was "URL is unknown to Google" with "No referring sitemaps detected", though
  the live sitemap lists it. Indexing requested by hand on 2026-10-26.
- `/f1-2027-driver-line-up` (PostHog sync, from 21 September): about position
  11 for the fortnight from 4 October, 33.6 the week of 18 October on 7
  impressions. Almost all of it is "haas 2027 lineup" queries. No query about
  penalty points, super licences or race bans reached the site, so the
  penalty-points page stays unbuilt.
- No query mentioning Rwanda, Kigali, Bugesera or an African Grand Prix since
  13 October.

### Next checkpoint

After Las Vegas (22 November): is Las Vegas indexed and ranking in its race
week, and has anything moved `/f1-team-mate-battles` off zero clicks.

## 2026-11-24: checkpoint after Las Vegas

Read from the PostHog GSC sync (impressions and position; its clicks column
under-counts, so clicks below are floors). 28 days to 21 November, last 7 days
shown separately.

| Page                                        | Impr (7d / prior 21d) | Position (7d / prior 21d) |
| ------------------------------------------- | --------------------- | ------------------------- |
| `/f1-team-mate-battles`                     | 58 / 443              | 7.1 / 7.4                 |
| `/f1-2026-las-vegas-grand-prix-predictions` | 5 / 11                | 63.4 / 23.1               |
| `/f1-2026-qatar-grand-prix-predictions`     | 2 / 1                 | 9.5 / 33.0                |
| `/f1-2026-abu-dhabi-grand-prix-predictions` | 0 / 4                 | - / 11.8                  |

- Las Vegas is indexed now (it collects impressions) but never ranked: about
  position 23 in early November and 63 in race week, on only four queries
  ("f1 las vegas predictions" and close variants). Mexico City was at 7.0 six
  days before its race. The likely cause is the late indexing (unknown to
  Google until the hand request on 26 October), not the page. Its `dateModified`
  is still 2026-10-01; Austin's is 2026-11-17.
- `/f1-team-mate-battles` holds position 7 on about 500 impressions a month,
  mostly "f1 h2h 2026" and "f1 teammate head to head 2026". The sync shows 3
  clicks over the 28 days, so it is off zero, but confirm the real count in
  the console before changing the snippet.
- Qatar and Abu Dhabi: too few impressions to call. Both sit around position
  10 ahead of their races.

### Next checkpoint

After Abu Dhabi (6 December): did Qatar and Abu Dhabi rank in their race weeks,
and what are the console clicks for `/f1-team-mate-battles`.

## 2026-12-08: checkpoint after Abu Dhabi

Impressions and position from the PostHog GSC sync, which ran to 5 December
(race weeks: Qatar 23 to 29 November, Abu Dhabi 30 November to 5 December).
Clicks are Google-referred visitors in PostHog since 10 November, because the
sync's clicks column under-counts.

| Page                                        | Impr (own race week)  | Position (own race week) | Google visitors |
| ------------------------------------------- | --------------------- | ------------------------ | --------------- |
| `/f1-2026-qatar-grand-prix-predictions`     | 8                     | 23.9                     | 40              |
| `/f1-2026-abu-dhabi-grand-prix-predictions` | 32                    | 12.2                     | 21              |
| `/f1-team-mate-battles`                     | 319 / 297 (two weeks) | 7.0 / 6.4                | 30              |

- Neither write-up reached the top 10 in its race week. Abu Dhabi was at 8.9
  the week before and slipped to 12.2; Qatar fell from about 11 to 24.
- They still sent people: Qatar 40 Google visitors and Abu Dhabi 21, far more
  than the sync's impressions allow. The sync drops anonymised queries, so on
  these pages it misses most of the traffic. Read clicks from PostHog
  referrers or the console, never from the sync.
- `/f1-team-mate-battles` went from about 60 impressions a week to about 300
  at position 6 to 7, and 30 people arrived from Google. The snippet is
  working: no change.
- The season is over, so the next write-up checkpoint is Bahrain 2027, with a
  write-up published 4 to 6 weeks ahead (see the 2027 rollover).

## 2026-12-12: off-season audit

Impressions and position from the PostHog GSC sync (14 November to 9
December, against the 28 days before). Google visitors are PostHog
`$pageview`s with a Google referrer, because the sync drops anonymised queries.

| Page                                 | Impr 28d / prior | Position 28d / prior | Google views 28d / prior |
| ------------------------------------ | ---------------- | -------------------- | ------------------------ |
| `/guides/f1-points-system-explained` | 1336 / 1176      | 39.4 / 40.0          | 0 / 2                    |
| `/f1-predictions-this-weekend`       | 893 / 329        | 19.3 / 23.7          | 46 / 37                  |
| `/f1-team-mate-battles`              | 855 / 507        | 7.0 / 7.1            | 33 / 25                  |
| `/f1-standings`                      | 674 / 1034       | 42.1 / 38.6          | 6 / 9                    |
| `/`                                  | 429 / 276        | 17.3 / 21.6          | 58 / 98                  |
| `/f1-2027-calendar`                  | 307 / 93         | 44.6 / 54.8          | 6 / 2                    |
| `/f1-qualifying-standings`           | 162 / 15         | 35.3 / 48.1          | 15 / 6                   |
| `/f1-2027-driver-line-up`            | 86 / 30          | 14.4 / 25.6          | n/a                      |

- Site-wide, weekly impressions rose from about 300 in September to about
  1,800 in the week of 30 November, and the average position went from about
  55 to about 24. Google visitors run 55 to 70 a week in race weeks.
- Working: `/f1-team-mate-battles` (position 4 to 5 on "h2h f1 meaning" and
  "race h2h meaning") and `/f1-predictions-this-weekend` ("free f1 predictions
  this weekend" 2.9, "who will win f1 this weekend" 6.8, "f1 predictions" 18).
  The Qatar and Abu Dhabi write-ups sent 50 and 27 Google views.
- Not working: the points guide and `/f1-standings` hold page-four positions
  on head terms ("f1 points system" 41, "f1 standings" 50). As before, that is
  authority, not content. The 2027 calendar sits at 44 to 47 for "f1 calendar
  2027" against formula1.com.
- Fixed today: after the 2027 rollover, `/races` listed only 2027, so the
  eleven 2026 write-ups and the other 2026 race pages had no inbound link. A
  crawl of all 68 sitemap URLs found nothing else wrong: every page returns
  200 with a self canonical, one h1, valid JSON-LD and unique titles and
  descriptions.
- The team-mate battles, standings and qualifying pages were redesigned the
  same day (cards and bars replaced by tables). Their titles stayed the same.
- A same-day check against the battles page's queries found the redesign had
  dropped what it ranks on: the "H2H is..." definition ("h2h f1 meaning",
  position 4 to 5), the per-team h2 headings ("ferrari h2h 2026", 5 to 7) and
  the session counts. All three are back, plus a line saying what race H2H
  counts. Standings and qualifying rank on their titles and tables, which
  stayed.
- Also fixed: the 2027 race pages at venues with no circuit guide had 96 to
  102 character descriptions (now 121 to 145), and the qualifying page had
  no BreadcrumbList.
- Left alone: cold (uncached) SSR takes 0.7 to 1.3 seconds against about 0.1
  seconds from the HTML cache, which serves most crawler visits. The crawl
  also flagged the `/cdn-cgi/l/email-protection` 404 on `/privacy` and
  `/terms`: that is Cloudflare Email Obfuscation, kept on deliberately, and
  `robots.txt` has disallowed `/cdn-cgi/` for it since 2026-09-05. No action.

### Next checkpoint

Mid-January: has `/f1-team-mate-battles` held position 7 after the redesign,
and is the Bahrain 2027 race page indexed 4 to 6 weeks before 14 March.

## 2026-12-19: 2027 line-up page snippet

Rampify (Search Console, 28 days to 16 December): `/f1-2027-driver-line-up`
had 0 clicks from about 590 impressions at position 11.6. Impressions jumped
from about 7 a day to about 64 a day from 9 December, peaking at 164 on 13
December. Of 119 queries, the biggest are "f1 2027 driver lineup" (47
impressions, position 12), "f1 seats 2027" (18, 7.2) and "2027 f1 driver
lineup" (12, 17.9); the "seats" and "confirmed seats" family ranks best, at 6
to 9. PostHog saw 11 visitors in 30 days; of 7 page leaves, 5 never scrolled
and none passed 57%, so no one reached the picks panel at the foot.

Changed:

- Title "F1 2027 Driver Line-Up: All 22 Drivers | Grand Prix Picks" became
  "F1 2027 Driver Lineup: All 22 Confirmed Seats by Team": the searchers'
  spelling, "confirmed seats", no brand suffix.
- The description now says the page has each driver's deal ("when each
  seat was settled" in PR 71, corrected the same day: not every deal note has
  a date).
- The picks panel (between seasons, the "picks open" email form) moved from
  the foot of the page to straight under the grid.

Read at the next checkpoint: clicks and CTR on the line-up page, and
`season_reminder_joined` with `placement` `f1_line_up_2027`.

## 2026-12-19: 2026 race pages and write-ups retired

`check:duplication` against prod found the sitemap back at 68 URLs and 74%
templated, above the 72% of the fourth AdSense refusal: the 24 2027 weekend
pages had joined the 12 2026 race pages and 11 2026 write-ups instead of
replacing them. Every 2026 race URL and write-up now 301s to the same venue's
2027 page (`/races` for Zandvoort), as `docs/race-weekend-page.md` planned.
Sitemap: 45 URLs, 60% templated. No page crosses 50% overlap; the worst 2027
pair was 17% (Mexico City and Austin).

### Next checkpoint

Mid-January, with the one above: are the 2026 URLs dropping out of the index
and are the 2027 pages picking up their impressions.
