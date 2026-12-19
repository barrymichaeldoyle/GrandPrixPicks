# SEO content policy

Read this before adding a page, a page template, or a sitemap entry.

Google AdSense turned `grandprixpicks.com` down four times for **"low value
content"**: 2026-08-02, 2026-08-13, 2026-09-06 and once more by 2026-10-06.
After the fourth we stopped applying for the foreseeable future; the site earns
from the F1 Store affiliate instead. The console gave no dates, no per-URL
detail and no reviewer notes beyond four boilerplate policy links, so the only
way to know where the site stands is to measure prod yourself.

The rules below are what those measurements said. They stay binding on SEO
work: duplicate and templated pages hold back search ranking whether or not
anyone is reviewing the site for ads.

## What the measurements found

Taken 2026-09-06 against all 82 sitemap URLs (fetch each, strip
`<script>`/`<style>`/`<head>`, strip tags, then drop the 135 words of shared
chrome — 20 header + 115 footer — because raw word counts flatter every page by
that much).

**The site grew in the direction it was rejected for.** 51 URLs in August, 82 in
September, and 59 of those 82 (72%) were one of four templates, up from 65% at
the previous rejection. Each round of "fix the thin content" had added pages.

**Length was not the problem.** Nothing was under 189 content words. The four
`/guides` explainers ran 750-1160.

**Sibling duplication was not the problem either.** Within a template, pages
shared 17-35% of their body text with each other — normal, and not the
scaled-content-abuse signal it can look like. Repeated driver-name sequences in
results tables make naive shingle comparisons look far worse than reality;
always subtract the chrome before comparing.

**Cross-template duplication was the problem.** About **70% of every circuit
page's body text was reproduced verbatim on the corresponding race page**
(73% Albert Park / Australia, 72% Lusail / Qatar, 71% Red Bull Ring / Austria,
19 of 23 in the 67-74% band). The circuit page was a strict _subset_ of a page
that also carried the schedule, the classification and the picks — 23 URLs, 28%
of the sitemap, asking to be indexed for content already published somewhere
stronger.

**Those 23 pages and their index were deleted on 2026-09-07.** The index and
any circuit without a write-up 301 to `/races`. A circuit that has a write-up
301s to that write-up (`circuitPageRedirectTarget`), so `/circuits/madring`
does not hand Madrid queries to the calendar. Canonicalising them had already
taken them out of the sitemap, so the remaining search win was one URL; the
reason to finish the job was that the site was still linking readers into a
duplicate of itself, from the footer, the dashboard rail, the calendar and
every race page, and that they were 23 pages of unfact-checked prose standing
behind an editorial review. The briefing itself survives: `circuitGuides.ts`
renders in full on every race page, which is now the only place it is
published. Venue analysis for a weekend belongs in that weekend's write-up.

## Rules

1. **A new page must carry something no other page on this site carries.** Not
   a new arrangement of facts that already exist here. Before adding one, run
   the duplication check below against the pages it will sit beside.

2. **When two pages overlap, the weaker one canonicalises to the stronger and
   leaves the sitemap.** It stays reachable and linked for players; it just
   stops competing. The shape to copy is `raceWriteupSeo.ts` (race page →
   write-up). Never build a canonical chain: point at the page that is itself
   indexed.

   Treat this as a holding position rather than a resting place. The circuit
   pages sat here for a month and the honest read afterwards was that a page
   worth reading should be merged into the page it duplicates, and a page that
   is not should be deleted and redirected. `circuitPageSeo.ts` was the second
   implementation of this rule and went with them.

3. **Do not add a fifth template.** Bulk-generated per-entity pages are what
   the site already has too many of, and Google treats machine-scaled
   templating as an abuse signal in its own right.

4. **Do not write another `/guides` explainer.** They fail on authority, not
   content — see `project_seo_guides_rank_not_content` in memory. A fifth
   becomes a fifth zero-impression page and cannibalises the one guide already
   pulling 18% of site impressions.

5. **Prefer subtraction.** Removing 23 near-duplicate URLs did more for the
   template ratio than any amount of new prose, and it costs no editorial
   review.

6. **Prefer first-party data to explanation.** Explaining Formula 1 puts the
   site in competition with publications that have covered the sport for
   decades, and it loses: sitewide average position is 57, which is page 6.
   What we hold and nobody else publishes is **how our players picked** — the
   finishing order a few hundred people expected, which is a different fact
   from the order that happened. `consensus.ts` and `SessionConsensus.tsx` are
   the first surface built on that principle; it is the direction for the rest.

7. **Server-render anything a reviewer or a crawler needs to see.** A `<Link>`
   or a paragraph behind a client `useQuery` is absent from the SSR HTML. This
   has bitten the site twice: it orphaned all 11 practice pages, and it left
   every unopened round's server HTML ending in the placeholder "Check back
   soon" instead of a real date.

8. **Never expose picks before a session locks.** `getSessionConsensus` returns
   null until the deadline. Publishing the crowd's order early would turn
   picking into copying and flatten the leaderboard it feeds. This is a product
   rule, not an SEO one, and it outranks any indexation argument.

## How to measure

```
pnpm --filter @grandprixpicks/web check:duplication
```

That script is this section, made repeatable, and it is the one to run before
adding a page. It reports content words per page with
the chrome subtracted, the templated ratio, worst sibling overlap inside each
template, and every page's closest match anywhere on the site, and it exits
non-zero on cross-template overlap at or above 50%.

Two things it has to get right, both of which a hand-rolled version gets wrong.
The chrome is measured rather than assumed, because the 135 words move when the
footer does; they were 138 on 2026-09-08. And it is measured by majority rather
than unanimity: a strict common suffix across all pages returned 0 words of
footer on one run and 118 on the next, because `/f1-predictions-this-weekend`
renders a signed-out "Sign in" control after its footer and whether that reaches
the crawler depends on the edge cache.

Baseline, measured against prod. The 2026-09-08 column is the state after the
practice pages and three guides were removed; the 2026-09-18 column is the
reading after the Haas seat guide and the ratified 2027 calendar; the
2026-09-21 column adds the Austin write-up, measured with that one page served
locally; the 2026-10-01 column adds the Mexico City, São Paulo and Las Vegas
write-ups the same way:

|                        | 2026-09-06 refusal | after circuit pages | 2026-09-08 | 2026-09-18 | 2026-09-21 | 2026-10-01 |
| ---------------------- | ------------------ | ------------------- | ---------- | ---------- | ---------- | ---------- |
| Sitemap URLs           | 82                 | 58                  | 42         | 43         | 43         | **43**     |
| Templated              | 72%                | 71%                 | 60%        | 60%        | 60%        | **60%**    |
| Worst overlap anywhere | 67-74%             | 37%                 | 37%        | 37%        | 37%        | **37%**    |
| Cross-template at 50%+ | 19 pages           | none                | none       | none       | none       | **none**   |

The 67-74% band that got the circuit pages deleted is gone, and the worst
figure left is 37% between `/races/hungary-2026` and `/races/austria-2026`,
inside the 17-35% band this doc calls normal. Templates are now race (17),
write-up (6) and guide (3), with 17 standalone pages: a race page leaves the
sitemap when its write-up exists, so the Austin write-up swapped one URL for
another. Its closest match anywhere is 9%.

The Mexico City, São Paulo and Las Vegas write-ups each did the same swap, so
prod stays at 43 URLs. Measured on prod on 2026-10-01 (against the deployment
URL, since the edge caches the sitemap for an hour), Mexico City and São Paulo
are each other's closest match at 32% and 28%: inside the normal band, and
higher than Singapore and Austin's 20% because consecutive rounds carry almost
the same championship standings block. With the standings and FAQ cut they
share 12-13%. Locally, on dev data, Las Vegas read 33% against São Paulo for
the same reason; re-measure it on prod once it ships. The standings block is
now the main thing live write-ups share, so it is the first place to look if
this figure climbs.

The Qatar write-up (2026-10-12, seven weeks out) swaps its race page the same
way. Measured locally on dev data with the whole sitemap served from the dev
server: Las Vegas reads 28% against Qatar and Qatar 22% against Las Vegas, the
worst figure anywhere is still 38% between two race pages, and nothing crosses
50%. Its circuit section carries the numbers and the weekend format rather
than the character of the track, because `circuitGuides.ts` already says
Lusail is fast, flowing and hard on tyres on the race page. Measured on prod
the same day: 22% and 28%, the same as locally.

The Abu Dhabi write-up followed the same day, seven and a half weeks out, so
every remaining 2026 round has one and the sitemap test's example of a race
page still advertised is now a finished early-season race. Locally it reads
27% against Qatar and Qatar 26% against it, the consecutive-rounds figure
again; nothing crosses 50%.

The manual version, if the script is ever in doubt:

```
curl -s https://grandprixpicks.com/sitemap.xml | grep -o '<loc>[^<]*</loc>' | sed 's/<[^>]*>//g'
```

Fetch each URL, strip scripts/styles/head, strip tags, drop the shared chrome
(compute it as the common word prefix and suffix across all pages — do not
hardcode 135, it moves when the header or footer changes), then report:

- content words per page, ascending;
- for each templated group, the share of 5-word shingles each page shares with
  a **sibling** in the group;
- for each page, the single other page on the site it overlaps most with. This
  last one is what found the circuit problem, and the sibling-only comparison
  missed it entirely.

## How a change gets announced

Bing, Yandex, Seznam and Naver consume IndexNow; **Google ignores it**, so this
speeds up the smaller engines only and is not ranking work. Two mechanisms, and
they deliberately do not overlap:

- **A publish pings immediately.** `results.ts` and `practiceResults.ts` call
  `indexNow.submitPublishedResult` / `submitPublishedPractice`, which submit the
  fixed URL lists in `packages/shared/src/indexNow.ts`: the race page, the
  tables a result moves, and the practice page whose `noindex` just came off.
- **An hourly sweep catches everything a person edited.** `indexNow.sweepSitemap`
  reads the **live** sitemap, compares each `lastmod` against
  `indexNowSubmissions`, and submits what moved. `isCoveredByPublishPing` skips
  the URLs the publish path already owns, so nothing is submitted twice.

The sweep reads prod rather than the deployment it runs in, because Convex
deploys before web: a sweep run against source could announce a page that is
not live yet. It records a URL on first sight **without** submitting it, so
shipping it did not submit ten unchanged pages at once, and it banks a stamp
only after the POST succeeds.

This covers exactly the pages nothing else announces: the guides, the five race
write-ups, and the two 2027 reference pages. A page with no `lastmod` in the
sitemap is skipped, because it has no review stamp to compare against.

Submitting URLs that did not change is how a site gets its quota throttled, so
resist widening either list.

## Before requesting another review

Not planned: applications stopped after the fourth rejection (October 2026).
The checklist stays for if that changes.

- Deploy first. The 2026-08-13 rejection graded the pre-fix site because the
  review was requested before the content deploy landed.
- Wait for Search Console to show the changes indexed. Repeat requests with no
  substantive change slow subsequent ones.
- The five race write-ups **were** audited on 2026-09-08, every claim against
  the raw text of the article cited beside it. Four fabrications and three
  wrong figures came out of it; see "Verifying a claim" in
  `docs/race-weekend-page.md` for how and what to repeat.
- `circuitGuides.ts` and the points and weekend-format guides were audited
  the same way on 2026-09-21. Sepang's guide said nobody on the grid had raced
  there (Hamilton, Verstappen and Alonso all started the 2017 race), Zandvoort
  was placed north of Amsterdam, Baku's castle section was "a car and a half"
  wide (it is 7.6 metres), and the weekend-format guide gave seven sprint
  rounds instead of six and said a sprint weekend keeps two practice sessions.
  Unsourced superlatives came out rather than being replaced. The Haas seat
  guide carries its own sources. As of that date nothing on the site is
  unchecked Claude-written prose.
