# Google Play listing

Entered in Play Console as drafts on 2026-12-23. Nothing has been sent to Google
for review. The App Store
equivalent is `STORE.md`; keep the two descriptions saying the same thing.

## Store listing

| Field             | Value                                                                    | Limit |
| ----------------- | ------------------------------------------------------------------------ | ----- |
| App name          | `Grand Prix Picks`                                                       | 30    |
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
had since January 2027. Play Console still holds the December set.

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
  drafts. versionCode 4 is on internal testing with no testers. It is older than
  the new look: do not promote it.
- **App links.** Play signs with its own keys, so
  `apps/web/public/.well-known/assetlinks.json` lists the EAS upload key and
  all three keys on Play Console's App signing page: the current classical and
  post-quantum pair, and the one they replaced. The snippet Play offers there
  names only the old one. Add any new key if the signing key changes.

## What is left before it is public

In order. "Agent" steps still need Barry's go-ahead, because they spend EAS
builds or reach players.

1. **Agent:** merge `android-readiness` (already at version 1.4.0) into
   `main` and push. The branch changes native config, so from then on updates
   over the air from `main` reach neither iOS 1.2.0 nor 1.3.0: cut the iOS store
   build from the same commit.
2. **Agent:** `eas build --profile production --platform android`, then
   `eas submit --profile production --platform android`, which puts a draft on
   internal testing.
3. **Barry:** publish that draft and add yourself as a tester.
4. **Barry:** on a real Android phone, install it from Play and check Google
   sign-in, a push notification arriving and opening the right screen, a
   `grandprixpicks.com` link opening the app, and how scrolling feels.
5. **Agent or Barry:** replace the icon, feature graphic and screenshots in the
   Play listing with the ones here.
6. **Barry:** tick the policy and export declarations, and the trader status Play
   asks for by February 2027. Give the review account under App access.
7. **Barry (optional):** run the closed test through Discord. Play does not
   require it for this account.
8. **Barry:** create the production release and send it for review.
9. **Agent:** once the listing is public, change the Android URL in
   `src/components/AppUpdateGate.tsx`, `siteConfig.apps.android` in
   `apps/web/src/lib/site.ts`, and the Discord line that mentions the Android
   beta in `src/screens/MoreScreen.tsx` and the web `Footer.tsx`.
