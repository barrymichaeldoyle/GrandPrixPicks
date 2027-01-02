# PostHog queries

The PostHog MCP asks for `info <tool>` and `read-data-schema` before every
query. For the questions this project asks, both are already answered here.
`info execute-sql` alone returns about 42k characters, and `read-data-schema`
for events about 13k, so skip them when a shape below fits.

Project: **Grand Prix Picks**, id 134013, EU cloud.

## Calling SQL

One JSON argument, `query`:

```text
call execute-sql {"query": "SELECT ... LIMIT 50"}
```

Always put a `LIMIT` on it. Results come back as a pipe-separated table.

## Excluding Barry and test accounts

`filterTestAccounts` only exists on the typed `query-*` tools. In SQL, add:

```sql
AND NOT (person.properties.email = 'barrydoyle18@gmail.com'
      OR person.properties.email ILIKE '%@grandprixpicks.com'
      OR person.properties.email ILIKE '%@barrymichaeldoyle.com'
      OR properties.$host ILIKE 'localhost%')
```

This does not catch Barry browsing signed out: with person-on-events, an
event carries the email only once that browser has been identified. His main
desktop person is `113692d4-ac34-5d86-a840-7fd7d105d2c1`, so also add
`AND toString(person_id) != '113692d4-ac34-5d86-a840-7fd7d105d2c1'` when a
funnel is small enough for one session to move it (on 2026-11-17 his was the
only landing session that reached the duels). A device that never signed in
is still not caught.

## Event names

Our own events are listed in `analyticsEventNames` in
`packages/shared/src/analytics.ts`: grep that rather than calling
`read-data-schema`. The busiest in September 2026 were `h2h_duel_selected`,
`prediction_saved`, `screen_viewed` (mobile), `session_results_tab_selected`,
`landing_picker_viewed` and `feed_loaded`. Web page views are `$pageview`,
with the path in `properties.$pathname`.

The write-up and hub pickers report `picker_viewed`, `picker_first_pick_added`
and `picker_top_five_completed` with `source` set to `writeup` or
`predictions_hub` (since 2026-10-20); the landing keeps its `landing_*` names.
They have no save wall: a signed-out visitor who presses save there emits
`prediction_signin_prompted` with the same `source`, and `prediction_saved`
carries it too.

Sign-in is measured from the request to the modal since 2026-11-18:
`signin_modal_opened` (`wait_ms` from the request, `path`),
`signin_modal_timeout` (never appeared within 4.5s) and `signin_modal_closed`
(`open_ms`, `signed_in`). Until 2026-12-01 these were sent only from routes
that mount Clerk from the first paint, so the landing page and the write-ups
(`ClerkSignInOverlay`) reported nothing: read no zero from before that date. A close with `signed_in: false` is a visitor who saw
the modal and left it (`apps/web/src/lib/signInFunnel.ts`). The calendar offer
reports `calendar_subscribe_clicked` (`provider`, `surface`) and
`calendar_subscribe_dismissed`. The footer's app links (`Footer`) report
`app_link_clicked` (`platform`: `ios` or `android`, `surface`: `footer`) since
2026-12-01. Taps on Safari's own Smart App Banner are not visible to us.

Since 2026-11-19 a pick save on a Clerk-free route opens the email-and-code
dialog instead of the modal, so the modal events above come mostly from the
header's Sign in button. The dialog reports `email_save_opened` (`path`),
`email_save_code_sent` (`flow`: `sign_up` or `sign_in`), `email_save_failed`
(`step`, `reason`, `needs_modal`), `email_save_completed` (`flow`),
`email_save_other_way` (went to the modal) and `email_save_closed` (`step`).
A new player's first username is `username_chosen` (`surface`).
Between seasons the landing hero takes an address for one email when picks
open: `season_reminder_joined` (`season`), since 2026-12-02. The list itself
is `scripts/gpp.mjs run seasonReminders:list '{"season":2027}' --prod`.
Since December 2026 the panel that closes the public pages takes addresses too,
and the event carries `placement` (`home` for the hero, otherwise the panel's
placement, such as `f1_standings` or `team_mate_battles`); an event without
it is from the hero.
Season picks report `season_picks_editor_opened` (`season`, `signed_in`,
`surface`: `landing` or `dashboard`, `has_picks` on the dashboard),
`season_picks_signin_prompted` (`season`, `surface`: a signed-out visitor
pressed save in the landing hero) and `season_picks_saved` (`season`,
`surface`, `after_sign_in`: true when `PendingPickSubmitter` saved a guest's
picks, with `surface` `landing_season_picks`). A guest save that is refused
reports `pending_pick_draft_recovery_failed` with `prediction_type`
`season_picks`. All added in December 2026: read the first event's date
before reading a zero.
The signed-out save buttons said "Sign in to save your picks" until
2026-12-02 and "Save your picks" from then, with "Free with an email. Scored
after each session." beside them (`GUEST_SAVE_NOTE` in `SubmitRow`). Baseline
for the 30 days before: about 40 signed-out visitors finished a Top 5, about
7 pressed save (5 of 16 on the landing page, which already had a reason line,
against 4 of 30 on the write-ups and hub, which had none), none signed up.
Checked on production on 2026-12-01: `email_save_opened`, `email_save_failed`
and `email_save_code_sent` all arrive, so a zero for one of them is a real
zero. To that date no visitor had submitted an email in the dialog.
The dialog's email step opened with "Save your picks" and "No password. We
email you a 6-digit code." until January 2027, when the heading became "Save
your picks free" and the line under it "Your score goes on the leaderboard. You
can change your picks until they lock." (the code line moved under the field).
Baseline from 22 December, when season picks opened, to 1 January, without
South African traffic: 5 visitors opened it, 2 completed it, 3 closed it on the
email step within 8 seconds.

A server-rendered signed-in dashboard reports `dashboard_ssr_timed` once,
from the client (since 2026-11-24, `useReportSsrTimings`). Stage milliseconds
from `fetchDashboardSsrData`: `session_ms`, `token_ms` (with `minted` true when
the cookie's token was stale and Clerk issued a new one), `dashboard_ms`,
`weather_ms`, `total_ms`, plus `home_query_ms` (the public query the render
also waits on), `ttfb_ms` (the browser's wait for the HTML, network
included) and `miss`. Read it against `$web_vitals` LCP for signed-in `/`.
`trusted` (since 2026-12-01) is true when the token was stale and the read
went out under `DASHBOARD_SSR_KEY` with no mint; `trusted` and `minted` both
true means that read failed and the mint ran inside `dashboard_ms`. `stale_s`
is how many seconds ago the cookie's token expired (null when live): a mint
with `stale_s` over 604800 is the 7-day grace doing its job (24 hours, so
86400, until 2026-12-08), a mint under it means the key is missing on the web
server. Before
then every load minted: `token_ms` p50 893, `total_ms` p50 1696, `ttfb_ms`
p50 2276 (26 loads), all from a worker running in Johannesburg, because
Smart Placement was not on (`/wrangler.toml`). Events before 2026-12-01 can
repeat within a session with identical values, so dedupe on them.

The web dashboard's activity stream (`FeedContent`) reports since 2026-12-05.
`feed_loaded` fires once per dashboard visit when the stream's first page
arrives; `feed_viewed` fires once when the stream is on screen, which on a
phone needs a scroll past the picks card. Both carry `events` (rows on the
first page), `from_others` (rows by another player) and `following` (how many
people the viewer follows). `feed_viewed` over `feed_loaded` is the share of
visits that reached the stream. `feed_paginated` (`page`) is Load more.
`follow_offer_viewed` fires once when a list of people to follow is on
screen, with `surface` (`feed_stream`, `feed_empty_state` or
`suggested_follows` for the rail's `SuggestedFollowsCard`), `kind` (`league`,
`nearby` or `top`) and `offered`. `surface` is the same value as `source` on
`user_followed`, so follows divide by views. A follow from a session board row
(web and mobile) has `source: feed_row` and no offer event: the row is the
offer, so divide it by `feed_viewed` with `from_others` above zero. Mobile sends `feed_loaded` with
the same three counts (builds made after 2026-12-05; earlier ones, `events` only)
and no `feed_viewed`: its feed is its own tab, so loading it is viewing it. Baseline before these events, from scroll depth over the 60 days
to 2026-12-05: signed-in phone visits to `/` had a median scroll of zero and a
median stay of 7 seconds (838 visits, 10 players), and 2 of 8 active web
players had followed anyone.

F1 Store clicks are `race_writeup_store_link_clicked` on every page, with
`placement`, and `sale: true` when the card was announcing a sale (since
2027-01-01, `docs/f1-store.md`).

Short visits are under-counted. Analytics loads after `load` plus an idle
window, then asks `/api/consent-region` which side of the GDPR line the
visitor is on, so a visitor who leaves within about a second or two of load
sends nothing. Until 2026-10-21 that wait was up to four seconds for Google's
consent manager, so bounce counts before then are floors. Visitors inside the
EEA, the UK and Switzerland are captured cookieless: in-memory persistence, no
replay, a fresh anonymous id per page load, so their sessions and retention do
not stitch across visits, unless they turn on "Analytics cookies" in the
footer (`AnalyticsCookiesButton`, choice in localStorage `gpp.analytics.cookies`).

To see what actually fired recently:

```sql
SELECT event, count() AS n, max(timestamp) AS last FROM events
WHERE timestamp > now() - INTERVAL 30 DAY AND event NOT LIKE '$%'
GROUP BY event ORDER BY n DESC LIMIT 30
```

## Common queries

Page views by path, last 7 days:

```sql
SELECT properties.$pathname AS path, count() AS views, uniq(person_id) AS visitors
FROM events
WHERE event = '$pageview' AND timestamp > now() - INTERVAL 7 DAY
  -- plus the exclusion above
GROUP BY path ORDER BY views DESC LIMIT 30
```

Search Console, per page (the warehouse sync). **Do not trust its `clicks`
column**: over its whole history it held 2 clicks, against the console's 17.
Position is sound. Impressions are a floor: the per-query table drops
anonymised queries, and in its race week the Qatar write-up showed 8
impressions while 40 people arrived from Google. For visits from search, count
`$pageview` by `$referring_domain` instead.

```sql
SELECT page, sum(impressions) AS impr, round(avg(position), 1) AS pos,
       count(DISTINCT query) AS queries
FROM googlesearchconsole.search_analytics_by_query_page
WHERE date >= today() - 28
GROUP BY page ORDER BY impr DESC LIMIT 30
```

Columns: `date`, `page`, `query`, `impressions`, `clicks`, `position`, `ctr`,
`search_type`.

Funnels and retention follow PostHog's own calculation rules, which approximate
SQL gets wrong. Use `query-funnel` / `query-retention` for those, and accept the
`info` cost.
