# Google Play listing

Entered in Play Console as drafts on 2026-12-23. Nothing has been sent to Google
for review. The App Store
equivalent is `STORE.md`; keep the two descriptions saying the same thing.

## Store listing

| Field             | Value                                                                    | Limit |
| ----------------- | ------------------------------------------------------------------------ | ----- |
| App name          | `Grand Prix Picks: Predictions`                                          | 30    |
| Short description | `Predict the F1 top five for every session and pick between team-mates.` | 80    |
| Category          | Sports                                                                   |       |
| App or game       | App                                                                      |       |
| Free or paid      | Free                                                                     |       |
| Contains ads      | No                                                                       |       |
| Website           | `https://grandprixpicks.com`                                             |       |
| Privacy policy    | `https://grandprixpicks.com/privacy`                                     |       |

Full description: use the App Store one in `STORE.md` unchanged. It is under
Play's 4000 characters and names nothing that is only on iOS.

The art is in `store-screenshots/play/`, in the look the app has
had since January 2027. Play Console has had this set since 2027-01-01.

- `icon-512.png`: `node apps/web/scripts/render-logo-png.mjs`, which draws the
  app icons too.
- `feature-graphic.png` (1024 x 500):
  `pnpm --filter @grandprixpicks/web render-play-graphic`, then strip its alpha
  channel with `scripts/prepare-store-screenshots.swift`. Play refuses one.
- `phone/` and `tablet-7/` (1080 x 1920) and `tablet-10/` (1440 x 2560): five
  screenshots each, all 9:16, drawn from the captures in
  `store-screenshots/raw/` by `node scripts/compose-store-screenshots.mjs`.

**The screenshots are staged.** They were taken on 2027-01-01 from a release
build on the dev backend. Every player on the leaderboard is made up, and the
Bahrain weekend was opened early by a temporary patch that is not in the code,
because no weekend was open. The driver names, circuit and screens are the real
ones. Dev results are invented too, so no screenshot shows a race result. Do not
retake the leaderboard from production: it shows real players.

## App content answers

| Form              | Answer                                                            |
| ----------------- | ----------------------------------------------------------------- |
| App access        | Some features need an account. Give reviewers the review account. |
| Ads               | No ads                                                            |
| Target audience   | 13 and over (the privacy policy sets 13 as the minimum)           |
| News app          | No                                                                |
| Government app    | No                                                                |
| Financial feature | None                                                              |
| Health            | None                                                              |
| Gambling          | None: nothing is staked, bought or won                            |

## Data safety

Checked against the code on 2026-12-23.

- Data is encrypted in transit: yes.
- Users can ask for deletion: yes, in the app at Settings, Delete account.
  Play also asks for a web address that explains deletion. The privacy policy
  covers it under "Your rights and choices".
- No data is sold or shared for advertising. Clerk, Convex, Sentry, PostHog and
  Expo process it for the app, which Play counts as service providers rather
  than sharing.

| Play data type               | From                                                   | Purpose                                                   | Required |
| ---------------------------- | ------------------------------------------------------ | --------------------------------------------------------- | -------- |
| Approximate location         | City from the IP address (Sentry; PostHog if opted in) | Analytics                                                 | Yes      |
| Name                         | Display name (Clerk; PostHog if opted in)              | App functionality, analytics, account                     | Optional |
| Email address                | Clerk; PostHog if opted in                             | App functionality, analytics, developer messages, account | Yes      |
| User IDs                     | Clerk ID, username                                     | App functionality, analytics, account                     | Yes      |
| Other user-generated content | Picks                                                  | App functionality                                         | Yes      |
| App interactions             | PostHog, opt-in                                        | Analytics                                                 | Optional |
| Crash logs                   | Sentry                                                 | Analytics (Play's word for finding crashes)               | Yes      |
| Diagnostics                  | Sentry                                                 | Analytics                                                 | Yes      |
| Device or other IDs          | Sentry install ID, Expo push token                     | App functionality, analytics                              | Yes      |

Photos are not declared: the app cannot upload one. The account deletion link is
`https://grandprixpicks.com/privacy#delete-account`. Entered in Play Console as
a draft on 2026-12-23.

## Already set up

- **Push.** Firebase app, `google-services.json` and the service account key in
  EAS. Delivery to a real phone is still to be tested.
- **Play Console.** The app, the forms above and the listing are saved as
  drafts. versionCode 5 (1.4.0) went to internal testing on 2027-01-01, with no
  testers yet.
- **App links.** Play signs with its own keys, so
  `apps/web/public/.well-known/assetlinks.json` lists the EAS upload key and
  all three keys on Play Console's App signing page: the current classical and
  post-quantum pair, and the one they replaced. The snippet Play offers there
  names only the old one. Add any new key if the signing key changes.

New builds are uploaded by hand in Play Console: EAS has no Play service account
key, so `eas submit --platform android` fails.

## What is left before it is public

In order. "Agent" steps still need Barry's go-ahead, because they spend EAS
builds or reach players.

1. **Barry (optional):** add testers on the internal testing page.
2. **Barry (optional):** on a real Android phone, install it from Play and check Google
   sign-in, a push notification arriving and opening the right screen, a
   `grandprixpicks.com` link opening the app, and how scrolling feels.
3. **Barry:** answer the AI asset question on the last step of the store listing.
   The text and pictures are saved there as a draft.
4. **Barry:** tick the policy and export declarations, and the trader status Play
   asks for by February 2027. Give the review account under App access.
5. **Barry (optional):** run the closed test through Discord. Play does not
   require it for this account.
6. **Barry:** create the production release and send it for review.
7. **Agent:** once the listing is public, change the Android URL in
   `src/components/AppUpdateGate.tsx`, `siteConfig.apps.android` in
   `apps/web/src/lib/site.ts`, and the Discord line that mentions the Android
   beta in `src/screens/MoreScreen.tsx` and the web `Footer.tsx`.
