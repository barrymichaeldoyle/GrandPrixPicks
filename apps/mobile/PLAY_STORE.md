# Google Play listing

Drafts for Play Console. Nothing here has been submitted. The App Store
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

Still to capture: at least two phone screenshots, from a production build with
the review account. The iPhone ones cannot be reused, because they show an
iPhone status bar.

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

Drafted from the code on 2026-12-22 and the App Store labels in `STORE.md`.
Read it against the form before publishing.

- Data is encrypted in transit: yes.
- Users can ask for deletion: yes, in the app at Settings, Delete account.
  Play also asks for a web address that explains deletion. The privacy policy
  covers it under "Your rights and choices".
- No data is sold or shared for advertising. Clerk, Convex, Sentry, PostHog and
  Expo process it for the app, which Play counts as service providers rather
  than sharing.

| Play data type      | From                   | Purpose           | Required |
| ------------------- | ---------------------- | ----------------- | -------- |
| Name                | Display name (Clerk)   | App functionality | Optional |
| Email address       | Clerk                  | Account           | Yes      |
| User IDs            | Clerk ID, username     | Account           | Yes      |
| Photos              | Google profile picture | App functionality | Optional |
| Other user content  | Picks                  | App functionality | Yes      |
| App interactions    | PostHog, opt-in        | Analytics         | Optional |
| Crash logs          | Sentry                 | App functionality | Yes      |
| Diagnostics         | Sentry                 | App functionality | Yes      |
| Device or other IDs | Expo push token        | App functionality | Optional |

## Setting it up

1. **Firebase, for push.** Add an Android app with package
   `com.barrymichaeldoyle.grandprixpicks`. Put its `google-services.json` in
   `apps/mobile/` and name it in `app.json` as `android.googleServicesFile`.
   Upload a service account key to EAS (`eas credentials`, Android, push
   notifications). Without this, registering for push fails with
   `E_REGISTRATION_FAILED`.
2. **Play Console.** Create the app and upload the first bundle by hand: Play
   does not take the first one through its API.
3. **App links.** Play signs the app with its own key. Copy that SHA-256 from
   Play Console, App signing, into
   `apps/web/public/.well-known/assetlinks.json` beside the EAS upload key that
   is already there. Until then `grandprixpicks.com` links open the browser on
   Play installs.
4. **Store links.** With a public listing, change the Android URL in
   `src/components/AppUpdateGate.tsx` and `siteConfig.apps.android` in
   `apps/web/src/lib/site.ts`. Both point at Discord today.
