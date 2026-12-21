# Grand Prix Picks for TRMNL: Product Specification

**Status:** Published as a public Recipe
([trmnl.com/recipes/485545](https://trmnl.com/recipes/485545)), approved 2
October 2026 (section 9); proposed for `usetrmnl/plugins`' Community plugins list in
[PR #153](https://github.com/usetrmnl/plugins/pull/153) (8 October 2026). The polling
endpoint is `apps/web/server/routes/api/trmnl/weekend.get.ts` (logic in
`apps/web/server/lib/trmnl.ts`), and the Liquid plugin is `apps/trmnl/`.  
**Product type:** Public TRMNL Recipe. No sign-in, no per-player data.  
**Marketplace name:** Formula 1 Race Weekend, tagline "F1 weekend: times,
results, news". The name matches the four "Formula 1 …" plugins already
listed, so a search for "formula 1" puts it beside them, and "Race Weekend" is
the difference from all four; "F1" in the tagline catches the other search.
The brand is on every screen (the title bar, the QR code), so the name is
spent on being found.  
**Specification version:** 0.3  
**Prepared:** 9 September 2026, revised 22 September 2026  
**Parent product:** [Grand Prix Picks](https://grandprixpicks.com)

TRMNL is an e-ink display (7.5" 800x480 2-bit grayscale on the OG, 10.3"
1872x1404 4-bit on the X, 31.5" 2560x1440 Spectra 6 colour on the Frame) that
wakes on a timer, asks a server for a PNG,
renders it, and sleeps. This plugin puts the current Formula 1 race weekend on
that screen: session times, results as they are published, the confirmed
grid, and the news behind them.

Platform facts below were read from <https://docs.trmnl.com> and
<https://help.trmnl.com> on 9 and 22 September 2026 and are marked
**verified**.

## 1. Why this is worth building

**It is a referring domain.** Per `project_seo_f1_standings` the bottleneck is
authority, not indexation, and the site has two referring domains. A listing in
the TRMNL marketplace is a third, on a relevant technical property, plus
whatever their newsletter and Discord produce. TRMNL has also paid plugin
developers since November 2025 (creator fund).

**It is an acquisition path that asks nothing of the reader.** The plugin is an
F1 news screen and never mentions weekend picks. A reader who wants more scans
the QR code and lands on the weekend's race page, where the site's
own picks CTA does the converting. The one exception is the off-season while
season picks are open (from their announcement, on or after 1 January, to the start of testing), when there is no
weekend to send a reader to and the screen asks for them by name (section 4). The QR link is tagged for PostHog (section 7), so the path is
measurable.

## 2. What is already on the marketplace

Searching "formula 1" on trmnl.com/plugins returns nine results that are four
distinct plugins:

- Formula 1 Races (upcoming race at a glance)
- Formula 1 Driver Standings
- Formula 1 Constructor Standings
- Formula 1 Calendar & Race Times

Plus Formula 2, Formula 3 and Formula E calendars.

Every one of them renders data anybody can pull from Ergast or OpenF1, as a
table, and **every one of them is equally true on Tuesday and on Sunday
night**. None carries news, practice results or the starting grid, and none
changes across a weekend. That is the gap this plugin occupies.

## 3. Platform constraints

### Verified

| Constraint                                   | Detail                                                                                                                                                                                                                                        |
| -------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Render model                                 | Device requests content on a timer; TRMNL's server generates a PNG. The device never receives a push.                                                                                                                                         |
| Plugins are **pull, not push**               | TRMNL polls us. We cannot initiate.                                                                                                                                                                                                           |
| A Recipe's markup lives **inside TRMNL**     | A Recipe is a private plugin with the Polling strategy, approved for listing: our URL returns JSON, and Liquid templates stored in TRMNL render it.                                                                                           |
| Changes propagate                            | Editing the Recipe's markup updates every install.                                                                                                                                                                                            |
| All four layouts are **required to publish** | `full`, `half_horizontal`, `half_vertical`, `quadrant`.                                                                                                                                                                                       |
| Polling URL interpolation                    | `trmnl.user.time_zone_iana` and `trmnl.user.locale` interpolate into the polling URL, so one endpoint serves every zone.                                                                                                                      |
| **On-demand refresh** (since May 2026)       | TRMNL polls just before the device draws. The plugin's refresh setting is now a floor: 15 minutes by default, 5 on TRMNL+.                                                                                                                    |
| Unchanged data means **no redraw**           | If the polled payload matches the last one, no new screen is generated. A wake without a redraw costs about 20% of one with.                                                                                                                  |
| Built-in `qr_code` Liquid filter             | Renders a scannable SVG in the markup. No image hosting needed.                                                                                                                                                                               |
| `TRMNL_SKIP_DISPLAY` is not for Recipes      | TRMNL asks published Recipes not to hide themselves from a playlist; owners get no indication why.                                                                                                                                            |
| Publishing is a manual review                | A Recipe is submitted from the plugin's settings page; Chef lints it and TRMNL's team reviews it, looking for "focus, not distraction" (section 9). Emailing team@trmnl.com with an install video is the route for OAuth Third Party plugins. |
| No content retention                         | TRMNL stores only the most recent rendered screen per plugin.                                                                                                                                                                                 |

### What they mean for the design

1. **A screen must stay true for as long as it sits on the device, and we
   never learn how long that is.** Data is fresh when drawn, but the image
   stays up until the next wake, an hour or more on a battery-friendly
   playlist. So session times are local clock times ("Qualifying Sat 16:00"),
   never countdowns, and nothing in the payload moves with the clock except at
   a real boundary (a session starts, a result lands). A ticking field would
   redraw on every poll for no gain. Computing "time until" in Liquid is worse:
   when the payload is unchanged TRMNL skips the render, so the countdown
   freezes. The same design serves a 5-minute TRMNL+ device; it just sees each
   boundary sooner.
2. **The quadrant layout is the most used**, because it is the mashup slot. It
   gets one fact: the lead (section 4).
3. **The satori/OG pipeline in `apps/web/src/lib/og/` is not the rendering
   path.** TRMNL renders Liquid with its Framework CSS.

## 4. What each phase shows

**Every screen described here is rendered, live, at
[grandprixpicks.com/trmnl](https://grandprixpicks.com/trmnl)**, for each
sample moment of a weekend, at every size at once (section 8). That page is built from
the same Liquid files and payload builder the plugin uses, so when this
section and the page disagree, the page is right and this section is the bug.

The screen changes with the weekend. The phase is computed on every poll from
the race document and what has been published; nothing is scheduled.

| When                                | Lead (every layout)  | Full layout, right column                              |
| ----------------------------------- | -------------------- | ------------------------------------------------------ |
| Weekend more than six days off      | "Coming up" rounds   | News, else standings                                   |
| Before the race is next             | `<Session> <time>`   | Qualifying result, else newer of news or sprint result |
| Race next or under way, no result   | `Lights out <time>`  | Grid if published                                      |
| Race result published, held for 36h | `Race winner <name>` | Whole classification                                   |
| No race left in the season          | Testing dates        | The news, beside launch dates (round 1 header)         |

The weekend shown is the next race, except that a race holds the screen for
36 hours after lights out so a Sunday result is still up on Monday
(`selectTrmnlRace`). A cancelled round is skipped.

**Between rounds** (`between_rounds`: the weekend's first session is more
than six days off, `isBetweenRounds`) the lead gives way to a "Coming up" list
(`upcoming` in `shared.liquid`): this Grand Prix and the rounds after it, each
as "R17 Azerbaijan GP 18 – 20 Sept". A session time weeks ahead was the
screen's biggest type ("Free Practice 1 / Fri 25 Sept, 9:30"); the dates say
when the weekend is, and the timeline below, still weekday and time, reads
correctly under them. Nothing carries a forecast or the "Next" badge. Six days
is the line a bare weekday is drawn at (`WEEKDAY_ONLY_WITHIN_MS`), so the
screen switches to the weekend the Friday before. The list shows as many
rounds as the slot holds: 3 on the full screen in landscape and 5 in
portrait, 3 in the half vertical, 2 in the half horizontal and the quarter.
The portrait OG's half vertical and quarter stack each round's number and
dates under its name, since one row of three wrapped every name. The payload
also sets `lead` to "Race weekend" and the dates, which is what markup from
before the list shows. The rounds come from `selectTrmnlUpcomingRaces`
(the next six), passed as `upcoming` by the polling endpoint and the `/trmnl`
page. After a back-to-back the screen never reaches this phase: the previous
race holds it until the next weekend is within six days.

**The off-season** (no race left, and the result hold over) is built from
the weekend screen's own parts (`off_season` in the payload,
`buildOffSeason`). Barry's calls on 2026-12-06: nobody wants the final tables
for three months, so the season just run is not shown; the news is the main
block; and the screen should look like the rest of the plugin, with flags and
a track map. On 2026-12-21 he dropped the map (three months out it was "a bit
much") for more news, and asked for the dates coming up (testing, livery
reveals) to stand out. So the screen is drawn as a race weekend is, with the
dates before testing where the weekend's timeline goes:

- **Header:** the next season's round 1 in the weekend header
  (`race_header`): framed flag, "Bahrain Grand Prix", "Bahrain International
  Circuit · Round 1 · 12 – 14 Mar". From the first round of `CALENDAR_2027`
  (`apps/web/src/lib/calendar2027.ts`), because the season is not in the
  game's tables until it is seeded.
- **Lead:** pre-season testing in the lead's place, "2027 pre-season testing"
  over "24 – 27 Feb", with "Wed – Sat · Bahrain" under it where the weekend
  lead has its forecast (`TESTING_2027`), then the checkered band, until its
  last day is over.
- **Dates to come** (`dates`, the `key_dates` template in `shared.liquid`):
  the car launches, livery reveals and F1's own season launch before
  testing, from `PRESEASON_DATES_2027` in `calendar2027.ts`, each as "Williams ·
  Mon 8 Feb · FW50 livery, London". A date stays up through its own day. That
  list is hand-maintained and sourced: add a team when it names its date. The
  full screen in landscape stacks what and where under the name with the date
  on the right, at a size up; portrait runs the four across a row like the
  timeline; the half vertical and the quarter put the name and date on one
  line and what and where under them (`compact`). The quarter shows the next
  one only, and not on the landscape OG while season picks are open: it has
  room for the call or the date, not both.
- **Season picks**, while they are open (`seasonPicksPhase`, from their
  announcement to the lock at the start of testing): "Make your season picks", "Predict the 2027
  championship before 24 Feb", under the dates, with the QR code beside it.
  The date is its own field (`closes`) so the template keeps it on one line.
- **News** in the other column (the full screen and the half horizontal) or
  under the dates (portrait, the half vertical and the quarter), up to the
  payload's twenty, which TRMNL's overflow engine trims to fit. A quiet news
  day leaves the column short; the map that used to fill it is gone.

Calendar days are formatted in UTC, so a zone west of Greenwich does not move
them a day earlier. The QR code is `/t/off`, or `/t/picks` while season picks
are open; both land on the home page, which between seasons shows the same
dates and, while they are open, the season picks button. The screen hands
over by itself: the lock is also when round 1 becomes the next race
(`loadNextUpcomingRace` holds it back until then, and `selectTrmnlRace` does
the same through `weekendPicksOpenAt`), so seeding the 2027 calendar early
does not end the off-season screen, and the call never outlives it. Until
9 December 2026 `selectTrmnlRace` had no such hold: once 2027 was seeded the
endpoint served "Coming up" for round 1, three months out. With next season
seeded, the endpoint's season is already next year's, so the off-season
`standings` and the `/trmnl` page's replays use the season before it.

The half and quarter layouts put the QR code beside the lead, not the header:
beside the header, "Bahrain Grand Prix" wrapped onto three lines in portrait.
Each takes the headlines that fit after the dates: none in a landscape OG
quarter, three in a landscape X half, more in portrait. The payload still
carries `standings`
for the season just run when there is no race, for installed markup from
before `off_season` (payload v2); the current templates ignore it. Only a
payload with neither says "No race scheduled.".

**A build-up with nothing to report** (no headline, result or grid yet) gets
the same championship in `standings`, and `focus` is `"standings"`
(`buildTrmnlPayload`). Not before the season's first race, which has no table.
`loadTrmnlWeekend` reads it for the race's season. The `/trmnl` page's replays
keep it only while the replayed weekend has scored no points, since today's
table would count results that moment had not seen (`replayWeekend`).

- **Full:** all 22 drivers in two columns, all 11 constructors in a third,
  and one news item beside the QR code in the landscape heading. In portrait
  the news follows the heading and the constructors follow the drivers.
- **Half horizontal:** the champion (a fitted value) and the constructors'
  champion, beside the drivers' top five. Two tables side by side wrapped
  every name and ran into the title bar.
- **Half vertical:** the title beside the QR code in landscape, stacked above
  it in portrait, then the drivers' top ten. The constructors' ten join them
  only on the tall portrait half.
- **Quadrant:** the title, then the champion and the constructors' champion
  beside the QR code.

**Race header:** the race flag beside the race name and weekend details. The
full landscape layout combines circuit, round and dates on one line, with a
larger race name above it. Portrait full screens use smaller type and allow
the details to wrap beside the flag and QR. On the X in portrait the name is
`text--xlarge` and the details `label--large`: the three lines then stand
almost the flag's height (150 of 180 px), and the longest name, "Barcelona-
Catalunya Grand Prix", still fits on one line; a size larger wraps it past
the flag. The smaller layouts keep those
details on two lines. The flag follows race identity (`raceCountries.ts`) and
the circuit follows the venue
(`circuits.ts`), so the 2026 Bahrain round flies Bahrain's flag over "Sepang
International Circuit". Circuit facts beyond the name (length, laps) are not
in the repo and are not shown.

Nothing is clamped: an ellipsis once cut the dates off. The dates never split
("1 – 3 May"): their spaces become
non-breaking in the template, because the Framework's label is a flex container
that swallowed the space before a nested no-wrap span.

The circuit and round text is black: gray small labels were too faint to
read on the X. In the full layout it is `label--base` on OG and
`label--xlarge` on X beneath a larger title. The other layouts keep their
smaller type.

Every flag in a layout stands the same height, matched to the text
beside it on each device: on the OG 56px, or 36px on the half-horizontal,
whose 200px-high slot overflowed at 48px; on
the X 96px on the full layout, 88px on the half-vertical and 68px on the
half-horizontal and quarter. Its width follows the flag's own shape: Monaco
is 5:4, Italy 3:2, the US 1.9:1. A fixed 3:2 box letterboxed the others inside
their frame, so the frames looked different sizes. The width is capped for
Qatar, whose file's viewBox is 75:18 and stretches to fit. On the X the cap
uses the named scale (`lg:w--max-48` is 192px): the Framework generates
bracketed sizes only up to `[128px]`, a larger one silently does nothing, and
that squeezed every X flag into the OG's 112px cap. A render test now rejects
any bracketed size over 128px in the templates. The flag is `shrink-0`, and
in the half-horizontal the header and QR code are `flex-none`:
`layout--stretch` gives every child of the row an equal third, which left the
header too narrow for a wide flag. A 2px black frame surrounds
the image, so white fields (Japan, Monaco, Poland) keep an edge against
the white screen. In 2-bit grayscale most flags stay recognisable, but
tricolours that differ only by hue (Italy, Mexico, Ireland) come out alike, so
the flag is never the only thing naming the race.
A single responsive flag image uses `image-dither`, so TRMNL converts the
colored source to the target device's palette. This applies to the main
race flag and the next-race flag on the finished screen.

The lead is a session name in title weight over the value in large type
("Free Practice 3" / "Sat 11:30"). The name was grey label text at first, which
left a big time with nothing saying what it was for.

**Session names** are compact in the full layout's timeline ("FP1", "Quali",
"SQ"), which leaves the width to the drivers and dates. The featured lead keeps
the full name ("Free Practice 1"), except "Sprint Quali": "Sprint Qualifying"
wrapped in the lead. "Free Practice" is this surface's wording; the rest of the
site says "Practice 1".

**Weather is per session.** Each timeline row carries its own forecast: one of
TRMNL's weather icons, the temperature, the chance of rain when it is 20%
or more (the race pages' cut-off), and the session's accumulated rain. The
user's Metric / Imperial setting selects °C, km/h and mm, or °F, mph and in
(the site's metric and US unit systems, via `unitSystemForTrmnl`).
It comes from the same per-session window
the race pages use (`buildWeatherSessions` and `summarizeSessionWindow` in
`weatherPresentation.ts`). A stale forecast shows nothing anywhere, and a
session beyond the forecast window shows nothing on its row. Icons are TRMNL's
own set at `trmnl.com/images/plugins/weather/` (Erik Flowers' Weather Icons,
served with open CORS), mapped from MET Norway codes by `weatherIconUrl`. Day
or night comes from the session's local start at the track (18:00 or later is
night), never from the code's `_night` suffix: beyond a couple of days MET
forecasts in 6-hour periods, and a 16:00 race in Baku drew a moon.

**Full:** the race header and QR code across the top. Left column: the lead and the
weekend timeline (sessions with local times, weather, as many of each one's
finishers as fit on its row, and a filled "Next" marker on the first session that has not started). Right
column: the grid on race morning, otherwise whichever is newer of the latest
session result ("Race result", "Qualifying result") and the headlines. It
offers seven headlines on the OG, eleven on the X in landscape, sixteen on
the Frame in landscape (its wider column fits a headline to a line), and ten on
the X in portrait; more than six headlines steps the type down once. The
off-season screen takes the payload's twenty, which the overflow engine trims. On a thin
news day (fewer than four headlines, none at all between rounds) the
headlines keep their natural height and the circuit's map (`race.lap`, from
`circuitLaps.ts`) fills the rest of the column. In portrait the stacked
columns become a flex column on those days (`full_thin_map`), so the map has
a fixed height to fit: as a grid row it had none, and ran under the title bar
on the X. The finished screen does the same with no news (`finished_map`),
putting the map between the winner and the next race. A horizontal divider
separates each adjacent headline. Every layout takes headlines in one order
(`formatNews` in `apps/web/src/lib/trmnl/payload.ts`): news that changes a
session (non-empty `affectsSessions`, such as a grid penalty) first, then the
rest, newest first within each. In plain recency order, a penalty filed early in
the week fell off the bottom of the list behind Thursday's colour pieces.
"Newest" is the later of `publishedAt` and `headlineUpdatedAt`, which a
republish sets only when it changes the headline: Colapinto's five places
becoming 15 is news again, a body typo fix is not.
The focus block owns the column's spare
height: TRMNL's overflow script hides news items that do not fit, and a
separate spacer read to it as content and hid most of them. When headlines fit,
the list is centred vertically in the column. On race morning
the grid fills the right column while the QR code stays in the header, with
one-line headlines under it: two on the OG, one on the X. They come from
`grid_news`, the headlines without the item that carried the grid.
A qualifying or sprint qualifying result is laid out the same way: the
classification at the top of the column, then one-line headlines from `news`:
two on the OG, one on the portrait X. On the landscape X the headline is a
full-width row under both columns, where it reads in full. A portrait OG has
no room for one under the stacked field, so it shows the classification
alone; with no news, the classification is centred.
When there is no news, result or grid yet, the right column shows the whole
Drivers' Championship by three-letter code (`championship` in `shared.liquid`):
two columns, or four in portrait where it stacks under the timeline. That is
every driver who has started a race, 23 in 2026 after the mid-season line-up
change, so the payload carries up to 26. Only before the season's first race
does it fall back to a short empty message.

The divider between the lead and the timeline is a checkered band with a whole
number of squares (47, or 59 in portrait), scaled to the column so it never
ends on a cut square and has a black square in both top corners. The lead's
forecast reads temperature, condition and wind with dots between them, each
icon beside its own value. In the timeline, temperature, icon, rain chance and
rainfall are separate table columns, so they line up whatever their widths.

**Every layout** shares the lead forecast (`lead_weather`): temperature · icon
and condition · rain chance, when worth mentioning · wind, and in the quarter,
which has no timeline, the session's rainfall. It is two groups, so a narrow
slot breaks between them instead of leaving a dot at the end of a line: on
every X full screen and in every portrait half and quarter they stack, one
group per line. On one line a long forecast ("Thunderstorms", gusts) squeezed
the groups into each other and wrapped the wind inside itself ("NE 11 /
km/h"). The
timeline's weather columns are shared too, and only upcoming sessions carry
them: once a session has run, its row shows its finishers (or "Awaiting
result") across those columns, since a past forecast says nothing and carrying
both crushed the narrow layouts. Every timeline (`fill` on the `schedule`
template) shows as many of `codes`, the session's ranked finishers in order,
as fit on one line: on the full screen 6 to 8 in landscape and 9 to 15 in
portrait; in the halves from 3 (half vertical, OG portrait) to 14 (half
horizontal, X portrait). It is CSS only:
the codes wrap and the row's fixed height clips the second line, so a code is
shown whole or not at all, and the name and time columns shrink to their
content (`w--0`) to leave the codes the spare width. Only the full screen
widens their padding: in the halves it pushed the table past the slot. `top3`
stays in the payload for markup that predates `codes`. Every row keeps the weather icon's height, so
the timeline's rhythm does not change as sessions finish. Race dates keep their en dash and
never break inside the range; where the header is two lines, it splits as the
circuit, then "Round 16 · 2 – 4 Oct", so no line starts or ends on a dot.

**Full, once the race result is in** (`race_finished`): the weekend is over,
so the timeline goes. The left column has the winner, the checkered band, the
latest headlines first published from lights out onward (three on the OG and
in portrait; on the landscape X, all twenty are offered to the overflow
engine, which keeps as many as fit above the next race). Pre-race changes stay
off this finished screen even when their headline was edited later. The
landscape X's grid and news area use `grow` with `h--0`
to take the remaining height without expanding for the headlines; the news
list fills that area so overflow measures its available height. Short
headlines can use the space that wrapping headlines need. "Race winner" is
a step smaller than the build-up's lead label on the X. The next round is a
small race header: its flag
beside "Next race · 2 – 4 Oct" with the name under it (`next_race`, from
`selectTrmnlNextRace`; absent after the season's last race).
The columns are equal halves on the OG and in portrait, and 7:5 on the
landscape X (`lg:landscape:col--span-7` / `col--span-5`): at half and half,
most headlines wrapped onto two lines; at 7:5 (measured 12 October 2026) the
classification's tables keep 9 to 43px to spare beside their widest cells
("1:42:00.785", "+1:30.862"), and 8:4 would wrap the winner's time. An
earlier 3:2 wrapped "+1 lap" onto two lines because the gap's space was a
plain space; it is a no-break space now. The winner's name fits either column
through value fitting. Both the `h--0`
fix and the all-headlines overflow were reverted by a TRMNL sync commit
three minutes after they landed on 4 October 2026 and reached devices
(the next race ran under the title bar on an X on 11 October), which is
why the README says to import before saving anything in TRMNL.
The right column, or the bottom in portrait, has the whole classification in
two columns (`classification` in `shared.liquid`): "P1" and the driver code,
as the championship reads, and the official gap, the winner's race time
("1:38:02.143") then each finisher's gap to them ("+0.196", "+1:04.221",
"+1 lap"; `formatGap` in `payload.ts`). A driver who did not finish shows
"DNF", "DNS" or "DSQ" in place of a position and no gap, here and in the
halves' top-ten lists, so the tail does not read as finishing places.

The gaps are OpenF1's `session_result` `gap_to_leader`, `duration` and
`number_of_laps`, kept on the result as `results.timing` (keyed by driver so a
penalty reorder keeps each gap with its driver). For qualifying and sprint
qualifying, OpenF1 sends `duration` as one best lap per part, kept as
`qualifyingSeconds` ([Q1, Q2, Q3], null where no time was set); the screen
shows pole's lap, then each driver's gap to the fastest lap of the last part
they set one in (`formatGap`, `fastestPerPart`), so a Q2 lap is never measured
against a Q3 one. They
are written by `openF1Results.recordResultTiming`, apart from publishing, so
they can never change a classification, a score or a notification; the
automatic poll, the admin fetch and applied rechecks all call it. Results
from before timing was stored are filled by
`scripts/gpp.mjs run --prod resultsRecheck:backfillTiming '{"season":2026}'`. A
result with no timing shows no gap rather than a made-up one. When OpenF1's
`session_result` is late, the result publishes from live timing, which
carries no gaps, so a race or sprint shows none until the first recheck
(+3h). Qualifying and sprint qualifying get their part times at once from the
laps feed (`recordLiveQualifyingTiming` in `openF1Results.ts`, split into
parts by `lib/qualifyingSegments.ts`, the same split the live board uses),
and the recheck replaces them with the official ones. Race control numbers
laps one higher than OpenF1 does, so a deleted lap is matched by its stated
time, or by lap N-1 when race control gives none. The
payload carries the whole race classification; the halves still show their
top five or ten.

**Half horizontal:** the compact race header sits above the lead and its
weather, with the QR code beside the lead, the whole block centred vertically
in the slot on the OG (`layout--center-y`) and at the top on the X and the
Frame (`lg:layout--top`), where the right column's news reaches the bottom.
Beside them, it shows the latest
result or, before results, the short weekend schedule followed by one headline
on the landscape OG. Everywhere else `news_fill` takes the rest of the column
under the schedule or result (up to ten headlines, which the overflow engine
trims to fit, and the circuit map under them on a day with fewer than
three). In portrait the OG's schedule shows the last four sessions, including
qualifying and the race, while the X shows five. A third column for the map,
tried on 10 December 2026, pushed the header off the X's left edge and left
the Frame's two text columns ending two thirds of the way down. Off-season,
the column is all news. Result names use a smaller size on the X so
all five remain above the title bar.

**Half vertical:** the compact race header and QR code sit above the lead and
its weather; on the portrait OG the QR code drops below the header, which
wrapped the race name to three lines beside it. Before results, the landscape
OG shows the last three sessions and one headline, or all five with no
headline; the X shows all five and up to three headlines. In portrait the
timeline drops the rain chance and rainfall columns: with them the table ran
past the slot (up to 29px on a sprint weekend). The portrait OG shows the last
four, and also drops the "Next" badge, since the lead just above names that
session, and pads its columns a little less (`tight`), which buys its third
driver.
Keeping the tail of the schedule preserves the qualifying and race times in
the narrow view. With no headline, or with a result in focus, the lead and
what follows it are centred together as one block, but only when there is
neither news nor a map to fill the slot. Otherwise the schedule or result is
followed by `news_fill` in the remaining height: up to six headlines on the
portrait OG, eight on the landscape X, fourteen on the portrait X, and the
circuit map under them on a thin news day.

**Quadrant:** the compact race header and QR code sit above the lead and its
weather, and stack in portrait. Its forecast adds the session's rainfall
unless it is "Dry", which only repeated the condition. One headline fits on the OG in
landscape. Elsewhere the news is a `news_fill` in the height under the lead:
up to eight headlines in portrait (the circuit map under them when there are
fewer than five) and up to six on the landscape X and Frame (the map under
fewer than three). Off-season, the news takes all the height under the lead,
with no map. A divider separates two headlines. Like every layout, its title bar reads
"GrandPrixPicks.com".

**The lead's weather** is the lead session's own forecast (`lead.weather`),
under the lead on every layout, worded as the race pages word it
plus the sustained wind (`sessionWeatherLine` with `wind`: "Partly cloudy ·
27°C · NE 16 km/h", "Rain · 23°C · 60% · SW 22 km/h", and "Clear · 24°C · N
25 km/h · Gusts 43 km/h" once gusts reach 40 km/h) beside its icon. An icon and
a temperature alone read as an orphan. Timeline rows keep the compact form
("23°C", icon, "60%", "2.4 mm" in Metric or "0.09 in" in Imperial); a
zero-rain forecast reads "Dry" unless a meaningful rain chance remains.

**Results** carry the whole field for a race or qualifying session and the
top ten for a sprint (`RESULT_ROWS`). The half-vertical shows ten as two
columns of five; the half-horizontal shows five. The full layout shows every
row in two columns (`classification` in `shared.liquid`): position, code and
time.

**After qualifying** the full layout's right column is the qualifying result,
whatever news is newer (`chooseFocus`): it is tomorrow's grid unless the
stewards change it, and a change arrives as a published grid, which then
takes the column (`focus: "grid"`). On the portrait X the whole field stacked
under the timeline ran under the title bar at P19, so while it is shown the
timeline keeps its last three rows there. The columns are
split by hand, although TRMNL's rules ask for their overflow engine (one
`.column` with `data-overflow-max-cols`). Tried on 23 September 2026, the engine
filled the first column before starting the second: ten rows came out 7 + 3
on the OG and 9 + 1 on the X, and a portrait X clipped the list after eight.

**Long values fit by width only.** TRMNL's guide says a text value also needs
`data-value-fit-max-height`, but their script says the opposite: without it
fitting is width-only, and a height check wrongly shrinks text to the minimum
size. So the lead has none.

**Long values fit.** The lead value carries `data-value-fit="true"`, the
documented name. Framework 3.x reads the legacy `data-fit-value` as well
(checked in the 3.4.0 `plugins.js` on 2 October 2026), so the attribute was
never what stopped long names fitting: the wrapper was. It is
`w--full`: TRMNL's fitting shrinks a value to its parent's width, and in a
centred flex column that parent was exactly as wide as the text, so "Kimi
Antonelli" ran under the QR code.

A practice row stops saying "Awaiting result" six hours after the session, so a
failed OpenF1 poll cannot leave it up until Monday.

## 5. Data

All public Convex queries, called from the Nitro route:

| Block             | Query                                                |
| ----------------- | ---------------------------------------------------- |
| Weekend selection | `races.listCurrentSeason`                            |
| News and grid     | `raceNews.list`                                      |
| Session results   | `results.getEnrichedTop5BySessionForRaceSlug`        |
| Practice          | `practiceResults.getPracticeSessionSummariesForRace` |
| Weather           | `weather.getByRaceSlug` (dropped when stale)         |
| Off-season dates  | `CALENDAR_2027`, `TESTING_2027` (`calendar2027.ts`)  |
| Off-season news   | `globalNews.listRecent` (20)                         |

Notes on news:

- `raceNews.list` returns the write-up selection for the round being shown,
  so a story published early for a later round never reaches this weekend's
  screen. **Go through it**, never a raw table read.
- The starting grid is researched as a news item each weekend and carried on
  that item as structured data (`startingGrid`, resolved to names by
  `raceNews.list`). The race-morning grid needs no pipeline of its own.
- News headlines stand alone on the display. The linked race page carries
  source attribution for its stories.

## 6. Layout and design

**TRMNL's Framework classes, no CSS of our own** beyond the Frame's wrapper
(below). Recipe markup lives in
TRMNL, and their publishing linter (Chef) flags inline `padding`, `margin`,
`color`, `font-size`, `display` and similar. Only the 2-bit-safe shades
(`black`, `white`, `gray-30`, `gray-55`) are used, and the icon is a black
mark on transparent, because the site favicon's chartreuse bars vanish in
grayscale. It is inline in the `title_bar` template, base64-encoded with
`base64_encode`, as TRMNL's guide asks, so drawing a screen never fetches it.
`apps/web/public/trmnl-icon.svg` is the same mark as a file. The directory
listing uses the colour icon instead (see "The icon" below). The flag's frame is a black box with 2px of padding
(`bg--black p--0.5`) rather than an inline border: TRMNL's rules allow no
inline styles, and the Framework has no all-sides border class.

**The TRMNL Frame is drawn as a wide X.** TRMNL gives the Frame
(`screen--frame screen--md screen--density-1x`, 2560x1440 at a pixel ratio of
1, read from `trmnl.com/api/models` on 9 December 2026) the OG's `md` size
class, so the Framework alone draws it at the OG's type sizes on ten times the
area, and no `lg:` class applies. Each layout therefore opens with
`frame_open` from `shared.liquid` when `trmnl.device.model` is `frame`: a
`screen screen--lg screen--density-2x` wrapper (plus `screen--portrait` when
turned) sized to the slot divided by 1.8 and scaled up 1.8, which is how the
Framework draws the X itself. Every slot is then an X slot of the same height,
only wider (full 1411x789 against the X's 1040x780, a quarter 705x395 against
520x390), so the `lg:` rules tuned on the X apply unchanged and the X's Inter
replaces the pixel fonts.

TRMNL's previews do not report the Frame. Its editor, its MCP server's
screenshots and possibly its listing draw a Frame screen with the viewer's own
device in `trmnl.device` (an X, `v2`, on 10 December 2026), so `on_frame` was
false and the X layout came out at the OG's size, tiny on the big screen. Each
layout therefore ends, off the Frame, with `frame_fallback`: a script that does
nothing unless TRMNL's screen has `screen--frame`, and then builds the same
wrapper around what the layout drew, before TRMNL's fitting scripts run.
TRMNL draws a preview of one slot (its editor, its MCP screenshots) in a
window the slot's size, with the slot as a full view and a screen only as tall
as its content (measured on TRMNL on 11 December 2026: a 720x2560 window, a
739px screen). The wrapper's percentage then came out at the content's height,
and a turned half_vertical filled the top 45% of its slot. So when the slot is
alone, the script sizes the wrapper from the window and lets the layout grow
to it. TRMNL sometimes sizes the window after the page loads, so the script
fits again on load, on every resize and from a `ResizeObserver`. A check
that skipped the fit when the screen already looked full missed those late
sizings. Measuring the screen instead (tried the same day) read the
content's height back and collapsed every turned preview. The
Frame's own portrait layout and its 16 headlines need `on_frame`, so a preview
shows the X's layouts, scaled. A real Frame reports `frame`, the model's name
in TRMNL's `/api/models`. The `<style>` block is emitted on every device for
the fallback's sake; all its rules are scoped to `.screen--frame`.

Two consequences:

- The wrapper's size is the one `<style>` block in the plugin, scoped to
  `.screen--frame .gpp-frame`. Inline it would exceed the linter's cap on
  inline styles, and trmnlp's style check leaves `.screen--frame` rules alone
  because the Frame is one fixed screen. The released trmnlp (0.13.2) counts
  CSS property names anywhere in the source instead, comments included, and
  fails past six: the wrapper takes the Framework's `m--0 p--0` and the block
  avoids the counted names, which a test in `render.test.ts` holds.
- The Framework sets a palette's inks on the `.screen` that carries the
  palette class, so a script in `frame_open` copies the palette, theme and dark
  mode classes from TRMNL's screen onto the wrapper; without it the dark theme
  drew black text on black in a mashup slot.
- The panel has no gray ink, so every Framework gray prints as a dot pattern,
  and the title bar and headline markers came out as speckle. The same block
  draws the title bar as a rule above the logo and the markers (headlines and
  result positions) solid. The rule is a top border, not an inset shadow, and
  the logo there drops the Framework's white stroke: on the device the logo is
  drawn as an opaque square, and with the shadow and stroke it cut a gap into
  the rule above it, leaving a stray dash at the left edge. On Spectra 6 the markers and the Next badge are
  red, the one colour the plugin adds; on the Frame's black and white palette
  they are black, or white in the dark theme.

**The Frame in portrait has its own full layout.** Turned, the full slot is
800x1422 at the X's scale, 37% taller than a portrait X, and the X's two
stacked columns left a third of it empty. `full.liquid` checks `frame_portrait`
(set in `shared.liquid` from `on_frame` and `trmnl.device.orientation`) first
and draws one column at larger type (`lg:text--xxlarge` race name,
`value--xxlarge` lead): header and QR code, the lead and its weather (or the
next rounds between races), the checkered band, the timeline, then the focus
(result, championship, grid or news) in the remaining height. With fewer than
four headlines the circuit map fills the space under them. Once the race is
finished it shows the winner, the classification, the news (or the map) and
the next race. Off-season it shows the lead, the dates to come, the season
picks call and the news in the rest of the column. Plain `text--*` sizes lose to `.title` in the Framework, so the
Frame markup uses the `lg:` variants. The other layouts keep the X's markup in
portrait: their gaps were spacing, fixed below.

**`news_fill` fills the spare height.** In the halves and the quarter the
news used to be a fixed count, so a quiet week left the bottom third of a
Frame or X slot blank. The `news_fill` template in `shared.liquid` takes the
height it is given (a `grow h--0` parent) and lets the overflow engine keep as
many headlines as fit. Below a threshold (`thin`, six by default) the
headlines keep their natural height (`flex-initial h--min-0`) and the circuit
map grows into what is left, never below 96px. Measured by rendering every
moment at every size and news count (none, the live set, twenty) and taking
the largest empty band as a share of the slot (a map counts by its drawn
track, not its box), the average worst band on the X and Frame dropped from
about a quarter of the slot to under a tenth. The exception is the Frame's
tall, narrow portrait halves: a map is as tall as the column's width allows,
so a quiet week still leaves space above and below it.

Our slot is drawn larger than the other plugins in a Frame mashup, which keep
the OG's sizes: on a 31.5" screen read across a room, that is the point. A
3x3 Fluid Mashup cell is smaller than an X quarter; TRMNL scales those down
with `screen--scale-xxsmall`, which the wrapper inherits. Flags print in
colour on Spectra 6 (`image-dither` maps them to its six inks).

Timing Sheet Minimal (`project_timing_sheet_minimal`) suits e-ink as it is:
flat, shadowless, no livery colour. Every livery-coloured competitor turns to
grey mush on the device.

## 7. QR code and tracking

Every layout carries the QR code without a caption, except while season picks
are open: then the code leaves the header (or the lead) and sits beside "Make
your season picks", so the call and the way to answer it read as one thing
(`season_picks` in `shared.liquid`). In the header it read as branding. The title bar reads
"GrandPrixPicks.com" (display casing, per
`feedback_brand_url_casing`), so the address is on screen without repeating it
under the code.

The code encodes a short link, `grandprixpicks.com/t/<race>/<phase>` (phase
`b`, `w` or `r`). A QR code grows with its payload: the full destination with
four UTM parameters is about 140 characters and drew a 147px code that pushed
the grid heading off the screen, while the short link draws 58px at 2px per
module (about 0.4mm on the OG). Error correction is
level M; TRMNL's filter defaults to H, which is for printed codes that get
scuffed.

The off-season codes are `grandprixpicks.com/t/off` (`utm_content=off_season`)
and, while season picks are open, `/t/picks` (`utm_content=season_picks`). Both
land on the home page. `/t/standings`, drawn by markup from before
`off_season`, still lands on `/f1-standings` with `utm_content=off_season`.

`server/routes/t/[...path].get.ts` expands it with `resolveTrmnlLanding` to
the race page, `/races/<slug>` (a 2026 slug then redirects to the 2027 page
for the same venue). The redirect adds:

| Parameter      | Value                             |
| -------------- | --------------------------------- |
| `utm_source`   | `trmnl`                           |
| `utm_medium`   | `qr`                              |
| `utm_campaign` | `trmnl_plugin`                    |
| `utm_content`  | `build_up`, `weekend` or `result` |

`utm_content` is the phase the screen was in when scanned. The path is
typeable, so the slug is matched against a strict pattern, an unknown phase is
dropped rather than repeated into analytics, and anything unrecognisable goes
to the home page, still attributed. The redirect is a 302, like the other
short links in `server/lib/socialRedirect.ts`. `pageViewProperties` in
`apps/web/src/lib/analytics.ts` sends `utm_content` with the other three.

## 8. Code

- `apps/web/server/routes/api/trmnl/weekend.get.ts`: the polling endpoint,
  `GET /api/trmnl/weekend?tz=<IANA>&locale=<lang>`. Public, cached 60s per
  zone and language, answers 503 on failure so TRMNL keeps the last good
  screen. A missing zone falls back to UTC and says so on screen; invalid or
  unexpected query parameters return 400 before any Convex reads.

The production Cloudflare zone has a cache rule for this GET path, ordered
after the signed-in bypass rule. It respects the endpoint's 60-second edge and
browser TTLs; verify with two identical requests and `cf-cache-status: HIT` on
the second. A rate limiting rule blocks non-TRMNL sources after 20 requests
in 10 seconds per IP, for 10 seconds. A path-scoped custom rule skips only
rate limiting for TRMNL's published IPv4 and IPv6 servers. Compare that rule
with <https://trmnl.com/api/ips> whenever polling fails or TRMNL changes its
server addresses. This is abuse protection for a public Recipe feed, not an
authentication mechanism for a future paid API.

- `apps/web/server/routes/t/[...path].get.ts`: the QR code's short link.
- `apps/web/src/lib/trmnl/payload.ts`: weekend selection, phase, formatting,
  QR landing. Pure and tested (`payload.test.ts`), including the rule that two
  polls in the same phase give an identical payload. It lives under `src/`
  rather than `server/` because the `/trmnl` page runs it too.
- `apps/trmnl/`: the plugin in `trmnlp`'s project layout (`src/settings.yml`,
  four layouts, `shared.liquid`). `trmnlp` needs Ruby 4 or Docker. To import
  by hand, zip the flat files in `src/`. `settings.yml` keeps `trmnlp`'s own
  serialization, so it is in `.oxfmtrc.json`'s `ignorePatterns`: `pnpm
  format` used to rewrite it.

### The screens page: `/trmnl`

`apps/web/src/routes/trmnl.tsx` shows every screen, for each sample moment of
a weekend, with all four sizes side by side, on any screen, with the payload
behind it. Three switches pick the screen: the device (`?device=og|x|frame`),
the orientation (`?orientation=landscape|portrait`) and the palette
(`?palette=`, one of `1bit`, `2bit`, `4bit`, `color-4bwry`, `color-6a`,
`color-7a`, `color-full`; the default is each device's own, 2-bit on the OG,
4-bit on the X and Spectra 6 on the Frame). A fourth,
`?news=`, shows any moment with 0, 1, 2 or 20 sample headlines instead of the
news as published (`sampleNewsVariant` in `scenarios.ts`; the server builds
each moment's variants, since news can change the focus block too). The
payload carries at most twenty headlines, so 20 shows the overflow as a device
would. There was a size switch as well; showing every size at once replaced
it. It is the place to check
a layout change, and the plugin's "learn more" link from the TRMNL directory.

- **The screens are the site's real weekends.** Each moment (between rounds,
  build-up, Friday, Saturday, race morning, finished, sprint) shows the next
  race if that
  moment has already come for it, otherwise the latest weekend it has come
  for, replayed as it stood then: so on a Tuesday the build-up is this
  weekend's, live, and the rest are last weekend's until this one reaches
  them. `pickReplay` and `replayWeekend` in `apps/web/src/lib/trmnl/replay.ts`
  do the choosing and the replaying (a replay hides results, practice and news
  published after its moment; results are taken to land a fixed lag after
  their session starts). Moments are defined against each race's own schedule
  (`momentAt`: Friday is three hours after the last Friday session, and so on).
  Between rounds is nine days before a weekend, and only after a gap: a
  back-to-back weekend is skipped for the one before it. Now is live for
  whichever of between rounds and build-up it is; the other tab replays.
- **Data** comes from `loadTrmnlWeekend` (`weekendData.ts`), the same loader
  the polling endpoint uses, so the page cannot fetch differently from the
  device. A replay of a finished weekend reads the write-up forecast
  (`weather.getForWriteup`), which outlives the weekend; the live one goes
  quiet once the race is over.
- **Loading** is a server function, `fetchTrmnlPageScenarios`
  (`pageScenarios.ts`), called from the route loader. Loaders are not
  code-split, so importing the builder there would put it on every page; the
  client sees only a stub. The page caches for a minute at the edge
  (`setRaceDataCacheHeaders`), because the build-up tab is live.
- **The off-season tab** draws the screen as it would be today, with the
  site's real off-season news (`SAMPLE_OFF_SEASON_NEWS` while there is none).
  Never a later moment: before season picks are announced, no public page may
  show them. The `season-picks` sample in `scenarios.ts` covers that state for
  the tests.
- **Samples** (`TRMNL_SCENARIOS` in `scenarios.ts`) remain for any moment no
  weekend has reached yet (the sprint before the first
  sprint weekend), and for the render and parity tests. Sample news uses
  invented headlines, and the page says when it is showing a sample. The news
  switch covers the empty state and overflow for every moment; the payload
  carries twenty headlines, while each layout caps what it offers based on
  available space. The full layout keeps the QR code in the header above them.
- **Feedback** (`routes/-trmnl/TrmnlFeedback.tsx`) sits under the screens:
  one box, sent through `support.submitRequest` with category `trmnl`, so it
  reaches the support inbox. Sending needs an account, deliberately: someone
  who found the plugin in TRMNL's directory has never seen the site, and this
  is their reason to sign up. A signed-out visitor writes first, presses
  "Sign in and send", and the message goes once sign-in completes; the route
  stays Clerk-free because sign-in goes through `requestSignIn`.
- **No jank between tabs.** Each screen is double-buffered: a new screen is
  drawn in a hidden frame and replaces the old one once TRMNL's script has
  fitted it, so a tab change never flashes white or jumps. The caption
  reserves two lines. A sweep of every tab on both devices measured a total
  layout shift of about 0.005.
- **A switch takes about a quarter of a second.** It took two to seven. The
  frames are sandboxed without `allow-same-origin`, so TRMNL's script never
  runs with this site's cookies, and Chrome gives each such frame a cache of
  its own: a document per screen re-fetched and re-parsed the Framework's 18MB
  stylesheet every time. So each `TrmnlScreen` keeps two frames that load
  `TRMNL_PREVIEW_SHELL` once and are then sent screens by `postMessage`; the
  shell swaps its body, re-runs the Framework's `terminalize()` and reports
  back. The hidden frame sits under a white cover, never at zero opacity:
  Chrome throttles animation frames in a cross-origin frame it takes to be
  invisible, and `terminalize()` waits on them, which alone cost four seconds
  a switch. A covered frame is not throttled. A spinner shows after
  400ms of waiting, which in practice is a frame's first boot.
- **Screens** are `trmnlScreenProfile` in `render.ts`, which turns the three
  switches into the Framework's own device classes (`TRMNL_PALETTES` lists
  the palettes). The OG in 2-bit is `screen--ogv2 screen--md screen--2bit`,
  800x480; in any other palette it is `screen--og screen--md` plus that
  palette's class (`screen--1bit`, `screen--color-4bwry` and so on). Portrait
  adds `screen--portrait` and swaps the dimensions.
  The X is `screen--v2 screen--lg screen--density-2x screen--4bit`: it lays out
  at 1040x780 CSS pixels and the Framework scales the whole screen by its 1.8
  pixel ratio to the panel's 1872x1404, so the frame has to be 1872x1404 or
  only its top-left shows. Its 2x density swaps TRMNL's pixel fonts for Inter.
  Before these classes were set the page rendered the Framework's default
  screen, which is 1-bit and neither device. Larger sizes on the X come from
  `lg:` prefixes in the templates (`lg:title--large`, `lg:table--large` and
  so on), which leave the OG untouched. The Frame is
  `screen--frame screen--md screen--density-1x screen--color-6a`, 2560x1440;
  `renderTrmnlMarkup` passes `trmnl.device` (model, the panel's own width and
  height, orientation) as TRMNL does, which is what turns on `frame_open`.
- **Rendering** is `apps/web/src/lib/trmnl/render.ts`: the real `.liquid` files
  (imported raw), rendered with liquidjs, plus shims for TRMNL's two
  extensions (`{% template %}` and `qr_code`). Half and quarter layouts are
  shown inside their mashup beside "Another plugin" slots, with TRMNL's
  Framework CSS and JS loaded from trmnl.com in a sandboxed iframe. The
  version is the one `settings.yml` pins (`framework_version`,
  `TRMNL_FRAMEWORK_VERSION`), never `latest`: 3.4 drew the dark theme's mashup
  slots black on black on every device, which the pinned version does not.
- **Palettes include the platform's image treatment.** `image-dither` only
  marks an image: TRMNL's renderer dithers it to the device's inks, and the
  Framework CSS and JS do not, so the OG flags showed in full colour on every
  palette. The preview document runs `DITHER_SOURCE` (Floyd-Steinberg to the
  palette's nearest ink, at the image's size in panel pixels; none on full
  colour). An image without `image-dither` is only snapped to
  the nearest gray, with no diffusion, on grayscale palettes.
  The sandboxed frame cannot read pixels from another origin, so
  `TrmnlScreen` inlines the flag as a `data:` URI first and holds the screen
  back until it has.
- **Parity:** on 22 September 2026 all 28 renders (7 scenarios x 4 layouts;
  the device changes only the screen class around them) were compared with TRMNL's own Ruby renderer (the `trmnl-liquid` gem, strict
  mode) and were identical once the QR SVG was set aside. liquidjs is still a
  different engine, so the device is the final check.
- **Tests:** `render.test.ts` renders every scenario at every size and fails on
  an unrendered tag, a missing lead, a QR code where there should not be one,
  or `0`/`undefined`/`null` inside a class attribute.
- **ICU spacing:** dates are formatted with plain spaces (`plainSpaces` in
  `payload.ts`). ICU inserts thin and narrow no-break spaces ("4 – 6 Sept",
  "10:00 AM") and which ones varies by version: Node and Chrome disagreed,
  which broke hydration on this page, and a glyph the device font lacks would
  draw as a box on e-ink. The payload JSON on the page renders client-only for
  the same reason.
- **Engine gap found:** liquidjs resolves a variable a `{% render %}` did not
  pass (`size`) to `0`, where TRMNL's Ruby Liquid falls back to the default.
  The page showed `class="title 0"` headlines the device would never have
  drawn. Blocks now take every variable explicitly (`headline_size`), and the
  class-attribute check above catches the next one.
- **Bundle:** `validateSearch` and `head` ship in the site's main bundle, so
  they must not import the renderer or the scenarios. When they did, liquidjs
  and the templates added about 125 kB to every page. The component is split
  into its own chunk (about 32 kB brotli), loaded only on `/trmnl`.
- **SEO:** indexed, in the sitemap and linked from the footer ("F1 on TRMNL")
  since 2026-10-02. The recipe's "learn more" link from trmnl.com lands here
  and is followed, which a `noindex` page would waste. The screens draw on the
  client inside iframes and are invisible to a crawler, so what gets indexed is
  the device photo (`public/images/trmnl/`) and the "What it shows" and "Setup"
  prose: 433 content words, 0% overlap with any other page by
  `check:duplication`. The palette and sample-news controls sit in a collapsed
  `<details>` (opened when the URL sets either), since they are for checking
  layouts rather than for a reader.
- **Listing copy:** the public overview must stay at 100+ words or TRMNL
  serves the recipe page `noindex`. On 2026-12-06 neither the repo's
  `apps/trmnl/src/settings.yml` nor a fresh `trmnlp pull` had a
  `recipe_overview` key: the long text lives in the `author_bio` field's
  `description` (the About text), which is what the repo edits. Keep it and
  this page's prose worded differently, so the two do not compete as
  duplicates.

## 9. Installing and publishing

Read from TRMNL's help centre ("Plugin recipes", "Demo data for publishing
plugins", "Importing and exporting private plugins") and its review team's
checklist, "A Checklist for Turning a Private Plugin into a Recipe for Others"
(trmnl.com blog, 27 April 2026), on 22 September 2026. Their UI moves, so
check before relying on a button's name or place.

### How the plugin is installed today

Barry's device runs it as a private plugin, "Grand Prix Picks"
(`trmnl.com/plugin_settings/485545`), set up by hand on 22 September 2026:

1. Plugins → Private Plugin → **Add new**. Name "Grand Prix Picks", strategy
   Polling, verb GET, no headers, polling URL:
   `https://grandprixpicks.com/api/trmnl/weekend?tz={{ trmnl.user.time_zone_iana }}&locale={{ trmnl.user.locale }}&units={{ units }}`.
   A form field goes into the URL as plain `{{ keyname }}`: an earlier
   `##{{ units }}` would have sent `##Metric`, which the endpoint rejects
   with a 400, freezing every device on its last screen. **Parse** shows the
   URL as TRMNL will call it (`units=Metric`).
   Save. Max refresh rate: every 15 minutes (the fastest without TRMNL+).
2. **Edit Markup**: each tab gets its file from `apps/trmnl/src`: Full,
   Half horizontal, Half vertical, Quadrant, and Shared (`shared.liquid`,
   without which every layout fails). Each tab saves on its own.

Things that cost time the first time:

- **Import new** (zip import) appears only on the private plugin list, and
  that list redirects to the "new plugin" form while the account has no
  private plugins. The first one has to be made by hand; import is available
  after that.
- A new plugin shows "No race scheduled." until its first poll after the
  markup is saved. TRMNL enforces the plugin's minimum refresh interval even
  on **Force Refresh**, so the first real screen can be up to 15 minutes
  away.
- To debug: **Parse** under the polling URL shows the URL with the owner's
  zone and language filled in; the plugin's **Timeline** says when it will
  refresh next and why it skipped; the device's **Logs** show each poll and
  any Liquid error. "Your variables" in the markup editor lists only
  `trmnl` until a poll has succeeded with markup in place.

To change the plugin: edit `apps/trmnl/src`, check it on `/trmnl`, commit,
then import them in TRMNL (GitHub Sync, `apps/trmnl/README.md`) or copy the
changed files into TRMNL's editor. A push only makes an import available:
nothing updates the plugin until it is imported, and a save in TRMNL before
the import commits TRMNL's old copy back over the repo (it did on 3 October
2026). `trmnlp push` can also do it (Ruby 4 or Docker, and a TRMNL API key). By hand:
`pbcopy < file`, click into the tab's code, select all, paste, ⌘S; the
editor is CodeMirror 6, so a SHA-256 of `.cm-content`'s `cmView.view` document
against the file confirms the paste. Last synced from the repo on 26 September
2026, with the `units` form field. The edits go both ways: TRMNL's reviewer
changed the live copy when approving the recipe (2 October 2026), and the repo
was brought in line by hand. On an X, the schedule's forecast labels are
`label--large` and its Next badge `label--base`, because the icon already holds
the row's height and the text can fill it at no cost. The one exception is the
full screen's landscape column (`forecast_size`), where at `label--large` a
sprint weekend's forecast row ran past the column into the headlines. The reviewer also added
`github_url` to `author_bio`, which puts a GitHub icon on the recipe page;
the bio's own "View source on GitHub" link went, and the Discord link (in the
repo since 27 September, never pasted) went live, when the form fields were
pasted from the repo the same day. Check the live editor against the repo
before the next paste.

### Publishing it as a Recipe

A Recipe is a private plugin TRMNL has approved for its directory
(trmnl.com/recipes). Owners **Install** it, which pulls in every later change
the author makes, or **Fork** it into an editable copy that no longer
updates. Forking needs the Developer add-on.

**Before submitting.** TRMNL's reviewers work through a checklist. Three
items on it were not met at first, and were fixed on 23 September 2026:

1. **Portrait.** They preview every layout on the OG and the X in landscape,
   and on the X in portrait, looking for whitespace and content cut off.
   `/trmnl` has an orientation switch (`screen--portrait`; the X is
   1404x1872, the OG 480x800). The
   full layout's two columns are a grid that stacks in portrait
   (`grid--cols-2 portrait:grid--cols-1`): side by side they wrapped every name
   and time and left half the screen empty. The half-vertical shows one column
   of ten results in portrait instead of two of five (`portrait:hidden` /
   `hidden portrait:block`), and the race-morning grid drops to its smallest
   rows on a portrait X (`lg:portrait:table--xsmall`). That alone still lost
   P11 and P22 under the title bar, so there the timeline keeps its last three
   rows, as it does under a whole qualifying field, and all 22 fit with one
   headline below. The half-horizontal's columns stack in portrait
   (`portrait:layout--col`): the header above the lead, the QR code beside
   the lead, then the schedule or result full width. The quarter puts its QR
   code below the race header in portrait. The grid children are plain flex
   columns: the Framework's `column` class is positioned by the `columns`
   engine and clipped its content inside a grid.
2. **Gray labels on 1-bit screens.** They flag `label--gray` as hard to read on
   an OG set to the 1-bit palette. Labels were then gray only on palettes with
   real gray ink (`2bit:label--gray 4bit:label--gray`): a 1-bit screen dithers
   gray text into speckle, and so does every colour palette. Since 3 October
   2026 no label is gray at all: "Awaiting result" and the grid's notes, the
   last two, were near unreadable in dark mode, which turned the gray into
   gray on black. `/trmnl`'s palette switch shows all six palettes.
3. **A way to contact the author.** `author_bio` in `settings.yml` now has
   `email_address` (barry@barrymichaeldoyle.com, confirmed as the address to
   list).

Also check:

- **Responsive breakpoints.** TRMNL Framework 3.3 uses device size classes,
  rather than viewport pixel thresholds. The finished view uses two equal
  columns on OG and a 7:5 split on the landscape X, stacking in portrait. A generic 900px
  tablet is not a reason to add a custom intermediate breakpoint. See the
  [Framework responsive guide](https://trmnl.com/framework/docs/3.3/responsive).
- **Date, weather, and units checks.** Payload tests cover London spring and
  autumn DST transitions, missing and stale weather, partial forecast
  coverage, and metric/imperial weather conversion. The polling endpoint
  normalizes units with `toLowerCase()` and reads anything but `imperial`
  as metric.

- **Automated review hints.** The templates have no inline style attributes;
  the checker SVGs use Framework `block h--auto` classes. Two hints may
  still appear: `checker` needs no arguments because it is static; Shared
  defines partials while each view supplies its own `layout` container.
  These choices are documented beside the markup for the human reviewer.
  Every image, including weather icons and the title-bar logo, now uses
  `image-dither`. The logo also retains `image-stroke`.
- **The Description field** on the plugin's settings page is the tagline in
  search results, capped at 35 characters. It is set: "F1 weekend: times,
  results, news" (the first draft, "F1 race weekend: times, results, news",
  was 37).
- **The icon.** The plugin's settings take a PNG or SVG, 512x512
  recommended. Since 27 September 2026 it is
  `apps/web/public/logo-storefront.png`, the brand mark in
  colour (chartreuse bars on the dark tile), the same raster as the app store
  listings. The directory is a colour web page, so the icon carries the brand;
  only the on-device title-bar logo has to survive e-ink, and that is inline
  in the template, not this upload. The first upload, on 27 September 2026,
  was the black mark on a white tile (`trmnl-icon-512.png`); the bare black
  mark before it vanished on TRMNL's dark UI. The dark tile works on both.
- **The overview.** "Public recipe overview" needs 100 useful words to appear
  in search. Set 27 September 2026 (170 words). It describes the screen; since
  2026-12-06 it says the off-season screen asks for a championship prediction
  in the weeks before testing.
- **Units is required.** The `units` select has no value on a plugin made
  before the field existed, and the browser blocks every save until one is
  chosen. Parse still fills in the `Metric` default.
- **Select defaults name the stored value.** A plain option list (`- Metric`)
  shows the option and stores it lowercased (`metric`), and `default` must be
  that stored value: `default: Metric` matched nothing, so a new install showed
  Units empty (3 October 2026). Quoted `'Metric: metric'` is not label/value
  syntax; TRMNL showed it literally. An install made before a default worked
  keeps "Please select…" until the owner picks one, so the endpoint reads
  any units value but `imperial` as metric and the templates read any theme
  but `dark` as light.
- **Theme is a form field, light by default.** TRMNL's own `dark_mode` is a
  plugin-wide setting only the author sees, so `settings.yml` keeps it `'no'`
  and the `theme` select gives each install the choice. The layouts read it
  as `trmnl.plugin_settings.custom_fields_values.theme`: a bare `{{ theme }}`
  is empty in markup (the keyname alone works only in the polling URL), and
  the first release rendered light on the device because of it. Dark puts the
  Framework's `inverse bg--canvas` on the layout and title bar (a script in
  `title_bar` moves it onto the view, so the gap between them is dark too),
  inverts the weather and wind icons, and draws the title-bar logo as white
  bars on its own black square: TRMNL dithers the icon onto white, and the
  title bar's stroke filter overrides `invert`. Only this plugin's slot of a
  mashup goes dark. `/trmnl` renders light; `render.test.ts` covers dark.
- **Form fields.** A plugin set up by hand has no `author_bio`. Paste the
  `custom_fields` block from `settings.yml` into the plugin's Form Fields
  box, then check its text and links render.

**The Recipe Master is the showcase.** On publishing, the plugin becomes the
"Recipe Master": every edit to it goes straight to every install, and its
latest full-screen render is the directory's preview image. So:

- Keep the Master as the demo. Install the published Recipe again for
  Barry's own device, and test changes on a copy (the clone icon) before
  editing the Master.
- The **Featured Image** is generated from the plugin's current render
  ("Generate marketplace preview") and then kept. The one set on 27
  September 2026 is Baku half an hour before qualifying, built from prod:
  FP1 to FP3 with their top three, qualifying next and the 13 headlines
  published by then. To make one like it, build the payload with
  `loadTrmnlWeekend` + `replayWeekend` + `buildTrmnlPayload` for the chosen
  moment, switch the strategy to Static with that JSON, save (TRMNL renders
  at once), generate the preview, then switch back to Polling and clear the
  static data. The plugin shows only public data, so there is nothing
  personal to leak.

**Submitting.**

1. On the plugin's settings page, use the publish option beside
   "Publish plugin?". Chef runs first; fix what it reports.
2. Choose **Public** (reviewed, listed in the directory and promoted by
   TRMNL) or **Unlisted** (no review, a shareable link straight away, not
   searchable). Unlisted is a good way to give a few testers a link that
   still receives updates, before going public.
3. TRMNL's team reviews a Public submission, usually within a day or two, and
   sends feedback if changes are needed. A plugin in review can be taken back
   to private and edited.
4. They ask how the plugin helps other owners and how the author will promote
   TRMNL. The answer: the only F1 plugin that follows the weekend as it
   happens (section 2), with no live timing, so it keeps to their "focus, not
   distraction" rule; promoted in r/GPPicks and on X around race weekends.

**After it is published.**

- A published Recipe cannot be deleted or unlisted without TRMNL's help,
  and every change reaches every install at once. Change the Master
  carefully, and keep the payload backward compatible: the Liquid always
  reads the endpoint's current shape, so a renamed field breaks every
  screen at the next poll. `v` in the payload exists for this.
- Link to the listing from `/trmnl`: an install button above the screens.
- TRMNL pays Recipe authors through its creator fund (since November 2025).

## 10. Copy rules for this surface

`docs/product-voice.md` governs, as everywhere. Things this surface makes
sharper:

- The screen is glanceable and cannot be scrolled or tapped. One fact per
  block, and nothing that does not change what the reader knows.
- It reports the weekend. It never mentions weekend picks, and news never
  tells the reader how to weight a Top 5
  (`feedback_writeups_report_dont_instruct`). The off-season's season picks
  call (section 4) is the one exception.
- No em dashes (`feedback_no_em_dashes`). A URL on screen is dead text; the QR
  code is the one way off the screen.

## 11. Open

- Whether a Liquid template sees `trmnl.system.timestamp_utc` change when the
  payload is otherwise unchanged. Irrelevant while all time logic stays on the
  server; recorded so nobody moves it into Liquid.
- Screens have been rendered with TRMNL's Liquid library and Framework CSS in
  a browser and in TRMNL's own editor, but not yet seen on a device with data.
- Remote `<img>` in markup appears to load at render time (TRMNL's own starter
  template does it for the title bar icon), but that is not documented for
  polled Recipes.

## 12. Deliberately not doing

Recorded so these are not re-litigated.

- **Anything per player.** No sign-in, no key field, no OAuth: no pick
  deadlines, scores, leagues or season form on the screen. The plugin is a
  public F1 screen, and the site converts.
- **Pick-game content** (consensus, H2H community split). They only mean
  something to players.
- **Live data.** No timing tower, no live running order during practice,
  qualifying or the race. The cadence cannot support it, a stale order is worse
  than none, and TRMNL screens against distraction.
- **Standings as the plugin's purpose.** Four plugins already do this. We would
  be the fifth table. The championship appears only in a build-up before its
  first headline. The off-season showed the final tables until 2026-12-06 and
  now shows the news instead.
- **A push-driven plugin.** Not available for published plugins.
- **Rendering through satori.** Wrong contract. Section 3.
