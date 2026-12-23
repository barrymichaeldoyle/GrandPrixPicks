# Google Play listing

Entered in Play Console as drafts on 2026-12-23. Nothing has been sent to Google
for review. The App Store
equivalent is `STORE.md`; keep the two descriptions saying the same thing.

## Store listing

| Field             | Value                                                    | Limit |
| ----------------- | -------------------------------------------------------- | ----- |
| App name          | `Grand Prix Picks`                                       | 30    |
| Short description | `Pick your F1 top five for every session. Free to play.` | 80    |
| Category          | Sports                                                   |       |
| App or game       | App                                                      |       |
| Free or paid      | Free                                                     |       |
| Contains ads      | No                                                       |       |
| Website           | `https://grandprixpicks.com`                             |       |
| Privacy policy    | `https://grandprixpicks.com/privacy`                     |       |

Full description: use the App Store one in `STORE.md` unchanged. It is under
Play's 4000 characters and names nothing that is only on iOS.

The icon (512 x 512) and feature graphic (1024 x 500) are in
`store-screenshots/play/`. Redraw the graphic with
`pnpm --filter @grandprixpicks/web render-play-graphic`, then strip its alpha
channel with `scripts/prepare-store-screenshots.swift`: Play refuses one.

The four phone screenshots there (1080 x 1920) are from the first Play build,
signed out. Still to capture with the review account: picks, scores and a
league. Leave the public leaderboard out, because it shows real players' names
and photos. The iPhone ones cannot be reused, because they show an iPhone status
bar.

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

## Setting it up

1. **Firebase, for push.** Add an Android app with package
   `com.barrymichaeldoyle.grandprixpicks`. Put its `google-services.json` in
   `apps/mobile/` and name it in `app.json` as `android.googleServicesFile`.
   Upload a service account key to EAS (`eas credentials`, Android, push
   notifications). Without this, registering for push fails with
   `E_REGISTRATION_FAILED`.
2. **Play Console.** Create the app and upload the first bundle by hand: Play
   does not take the first one through its API.
3. **App links.** Done on 2026-12-23. Play signs with its own keys, so
   `apps/web/public/.well-known/assetlinks.json` lists the EAS upload key and
   all three keys on Play Console's App signing page: the current classical and
   post-quantum pair, and the one they replaced. The snippet Play offers there
   names only the old one. Add any new key if the signing key changes.
4. **Store links.** With a public listing, change the Android URL in
   `src/components/AppUpdateGate.tsx` and `siteConfig.apps.android` in
   `apps/web/src/lib/site.ts`. Both point at Discord today.
