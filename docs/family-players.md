# Family players

Status: built 2026-12-08. Proposed and built the same day.

A player with a normal account adds players for people who will not run their
own: children, or an older parent who doesn't use apps. A family player has a
nickname and nothing else: no email, no login, no public profile. The account
holder makes picks for them, or hands over the device, from inside their own
account. Family players are scored like everyone else and compete in private
leagues.

We never ask a family player's age. Children and adults get the same rules,
which are the ones a child needs. Asking would mean collecting the data this
design avoids.

## Why this shape

Children under 13 never create an account, so we never collect personal data
from a child. The account holder is the user, and a family player is
something they create, like a league name. That keeps us outside COPPA's
verifiable-parental-consent rules and the GDPR digital-consent ages (13 to 16
depending on country). The design has to keep that true: no field on a family
player may hold contact details, a photo or a real full name, and nothing
about one is public.

Accounts are "13, or older if the law in your country sets a higher age", with
a parent's permission under 18 (`/terms#age`, the App Store age suitability
URL). Children play through someone else's account. The privacy policy has a
"Children and family players" section (`/privacy#children`).

## Data model

Family players are `users` rows with `managedBy` set to the account holder.
Predictions, scores, H2H, default picks, standings and league membership are
all keyed by `userId`, so scoring, rescoring, standings and league boards work
unchanged. The cost is exclusion: every place that lists or contacts users
must skip them (below).

Rejected: a separate `players` table with every game table re-keyed (weeks of
migration and risk to the core game), and storing family picks on the
account holder's rows with a profile field (breaks the one row per user, race
and session that scoring relies on).

- `users.managedBy`, index `by_managedBy`.
- `displayName` holds the nickname; `username` stays unset, so there is no
  `/p/` page, no username search and no following. `clerkUserId` is
  `family:<owner>:<time>:<random>`, which no Clerk id can match.
- `familyPlayer: true` is copied onto `scores`, `h2hScores`,
  `seasonStandings` and `h2hSeasonStandings` when they are written, so a
  board can drop the row without reading `users`.
- `helmetColor`, `carColor` and `accessory` are the only other choices they
  carry. The account holder sets them with `users.setMyCarColors` and
  `accessories.setMyAccessory`, both with a `playerId`. They can earn every
  accessory except the season crowns, which come off the public board.
- Up to 6 per account (`MAX_FAMILY_PLAYERS`), nicknames up to 20 characters,
  distinct per account, through the same name filter as display names.

Code: `apps/backend/convex/lib/familyPlayers.ts` (helpers) and
`apps/backend/convex/familyPlayers.ts` (the public functions).

## Acting for a family player

`resolvePlayer(ctx, viewer, playerId)` returns the viewer, or the family
player they manage, and throws for anyone else (`resolvePlayerOrNull` in
queries). These take an optional `playerId`; nothing else does:

- `predictions.submitPrediction`, `predictions.randomizePredictions`,
  `predictions.myWeekendPredictions`
- `h2h.submitH2HPredictions`, `h2h.myH2HPredictionsForRace`
- `users.setMyCarColors`

Season picks are not available to family players.

## Where family players do not appear

- Every board built on `streamRankedLeaderboardRows` or
  `loadCombinedSeasonRows` drops them unless the caller passes
  `includeFamilyPlayers`, which only the league boards do. That covers the
  season, H2H and combined boards, profile ranks, season recap and the OG
  cards.
- Weekend boards and counts that walk `scores` / `h2hScores` skip
  `familyPlayer` rows: `leaderboards.ts` (non-league), `lib/weekendRank.ts`,
  `home.ts`, live scoring (`liveScoring.ts`).
- Consensus (`consensus.ts`) leaves their picks out: an account holder picking
  for three people is one opinion.
- Feed: `insertPlayerFeedEvent` (`lib/feedSort.ts`) writes nothing for them.
- Bells: `insertInAppNotification` (`inAppNotifications.ts`) writes nothing.
- Push and email: `notificationDelivery.enqueue` and
  `notificationEmails.queue` refuse them.
- `follows.follow` refuses them. `siteTotals` does not count them.

`familyPlayers.test.ts` seeds an account holder with a family player who has
picks and scores, and checks the public boards, feed and bells leave them out
and the league board has them.

## Leagues

A family player can be in a private league only, added by their account
holder, who must be a member (`addFamilyPlayerToLeague`). They do not count
against league limits and cannot be made admin. When the account holder
leaves a league, their family players leave with it. The member list shows
the nickname marked "Family player", with no profile link or follow button
(`LeagueMembersList`).

## Accounts and deletion

- Deleting the account holder (`startUserDeletion`) removes their family
  players from every league, then deletes each through the same pipeline.
- Removing a family player (`removeFamilyPlayer`) does the same for one.
- A family player cannot take over their profile yet: a child who turns 13,
  or a parent who gets comfortable with the app, signs up and starts fresh.
  Transfer later: invite by email, attach their Clerk id, clear `managedBy`,
  give them a username, and their history comes with them.

## Analytics

Picks for a family player fire no analytics events of their own. Any event
on the page belongs to the account holder; no nickname or player id is sent.

## UI

Web:

- Settings, Family section (`routes/settings/-components/FamilySection.tsx`):
  add, rename, remove.
- Dashboard, "Family picks" rows under the weekend picks
  (`routes/-dashboard/DashboardFamilyPicks.tsx`): one row per family player,
  opening the same Top 5 and team-mate pickers with `playerId`. A family
  player's picks always cascade to every open session. Local drafts are kept
  apart with `forFamilyPlayerDraft` (`packages/shared/src/picks.ts`), whose
  key the sign-in drain does not read.
- League page, "Family players" box on private leagues
  (`routes/leagues/$slug/-components/LeagueFamilyPlayers.tsx`): add or remove
  each one.

Mobile: the same "Family picks" rows on Home
(`apps/mobile/src/screens/picks/FamilyPicks.tsx`), using the Top 5 and H2H
editors with a `draftScope`. Family players are added and managed on web;
mobile has no leagues (`docs/mobile-mvp.md`).

## Later

- Reminders to the account holder that name a family player with no picks.
- Transfer to their own account.
