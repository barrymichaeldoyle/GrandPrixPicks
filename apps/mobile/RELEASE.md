# Releasing the mobile app

## Before the first production build

**1. Set the build-time environment variables on EAS.** The app reads seven
`EXPO_PUBLIC_*` values at build time. A cloud build has no `.env.local`, so
anything missing here ships as `undefined`: no backend, no auth, no crash
reporting, and no obvious symptom until someone opens the app.

Each build profile in `eas.json` names an EAS environment
(`development` / `preview` / `production`), so set them per environment:

```sh
eas env:create --environment production --name EXPO_PUBLIC_CONVEX_URL --value https://<prod>.convex.cloud
```

| Variable                                | Notes                                  |
| --------------------------------------- | -------------------------------------- |
| `EXPO_PUBLIC_CONVEX_URL`                | Production deployment, not the dev one |
| `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY`     | The `pk_live_…` key for production     |
| `EXPO_PUBLIC_SENTRY_DSN`                |                                        |
| `EXPO_PUBLIC_SENTRY_ENV`                | `production`                           |
| `EXPO_PUBLIC_SENTRY_TRACES_SAMPLE_RATE` | Defaults to `0.2`                      |
| `EXPO_PUBLIC_POSTHOG_KEY`               |                                        |
| `EXPO_PUBLIC_POSTHOG_HOST`              |                                        |

**Do not set `EXPO_PUBLIC_SENTRY_RELEASE` or `EXPO_PUBLIC_SENTRY_DIST`.**
`@sentry/react-native` uploads source maps and dSYMs under
`<bundleId>@<version>+<buildNumber>` with dist `<buildNumber>`, and derives the
same pair at runtime when neither is set, so leaving them empty is what keeps
the two in agreement. A hand-pinned value only creates a way for them to
diverge: `autoIncrement` moves the build number every build, and the symptom is
silent, since the upload still succeeds and the build log still looks clean
while every crash arrives minified. They were removed from
`check-release-env.mjs` on 2026-09-09 for that reason.

The `eas-build-pre-install` hook checks all ten variables below for the
production profile, including the Sentry upload secrets, and rejects a build
that would otherwise ship without them. It also rejects a non-live Clerk key
or a Sentry environment other than `production`.

**2. Set the Sentry upload secrets**, or the first production crash arrives as
minified frames and tells you nothing:

```sh
eas env:create --environment production --name SENTRY_AUTH_TOKEN --value <token> --type secret
eas env:create --environment production --name SENTRY_ORG --value <org>
eas env:create --environment production --name SENTRY_PROJECT --value <project>
```

Sentry 8's pnpm-aware build scripts and Metro integration are enabled. A
production build intentionally fails if upload credentials are missing or an
upload fails; do not bypass that check. Confirm the EAS build log contains
successful source-map and dSYM uploads before sending the build to TestFlight.

## Building

```sh
eas build --profile preview --platform ios       # internal testing
eas build --profile production --platform all    # store builds
eas submit --profile production --platform ios
eas submit --profile production --platform android   # a draft on internal testing
```

What is left before Android is public is listed in `PLAY_STORE.md`.

A submission that ends in `EAS_UPLOAD_TO_ASC_VERSION_DUPLICATE` has usually
already succeeded. Apple burns a build number the moment it accepts the upload,
permanently and per version train, so the second `eas submit` of the same
binary is refused whether or not the first one worked. `eas submit` prints only
"Something went wrong" and the Expo web page shows no logs; the real message
lives on the submission's `jobRun.errors` in the GraphQL API. **Look in
TestFlight before resubmitting.** If the build is there, you are done. If it is
not, Apple accepted and then discarded it during processing (check the rejection
email), and the fix is a rebuild for a fresh number, never a retry.

`appVersionSource` is `remote`, so EAS owns the build number and
`autoIncrement` bumps it on every production build. The `version` in
`app.json` is still yours to set. The iOS build number is deliberately omitted
from app config because EAS ignores it in remote-version mode.

App Store listing fields are kept in `store.config.json`. Validate them with
`eas metadata:lint`; after the first binary reaches App Store Connect, publish
them with `eas metadata:push`.

## Over-the-air updates

`expo-updates` is installed, so a JavaScript-only change can reach installed
apps without a store build. It first works for builds made **after** the one
that added it: 1.1.1 and earlier have no update client in them.

```sh
pnpm --filter @grandprixpicks/mobile ota:production --message "Fix the duel sheet title"
pnpm --filter @grandprixpicks/mobile ota:sourcemaps
```

The first publishes the bundle to the `production` channel (`eas.json` gives
the `preview` and `production` build profiles a channel each; `ota:preview`
publishes to the other). The second uploads its source maps to Sentry from
`dist/`, which `eas update` leaves behind. They are matched by debug ID, not
by release, so one upload covers every build the update reaches. It needs
`SENTRY_AUTH_TOKEN` readable outside EAS's servers: a variable stored with
`secret` visibility is not, so store it as `sensitive`, or put it in
`.env.local` and run `npx @sentry/expo-upload-sourcemaps dist` directly.

**When it applies.** The app checks on launch, downloads in the background and
runs the new bundle on the next cold start, so a fix lands one launch late.
Anything that has to change for everyone at once belongs on the backend
instead, which is why mobile reads `seasonPicks.getSeasonPicksStatus` rather
than a constant in the bundle.

**Which builds get it.** `runtimeVersion` in `app.json` uses the `fingerprint`
policy: a hash of everything that shapes the native app (config, plugins,
native dependencies, `eas.json`). An update is delivered only to builds with
the same hash, so a bundle that needs native code a build does not have never
reaches it. The cost is the other direction: after any native change (a new
native package, an SDK bump, an `app.json` or `eas.json` edit) updates stop
reaching the store build until a new one ships. `eas update` prints the
runtime version it published for; compare it with the store build's
(`eas build:list`) when an update does not seem to arrive.

`fingerprint.config.cjs` and `.fingerprintignore` keep the hash the same on
the EAS build server and on a developer's machine: package.json scripts and
`.gitignore` are skipped, and the generated `ios/` and `android/` are left
out. Checked on 2026-12-05: the iOS hash is identical with and without a local
`ios/`.

**What may go out this way.** Fixes and changes inside what the reviewed app
already does. A new feature a reviewer has not seen, or anything touching
purchases, goes through a store build.

Sentry tags every event with `expo.updates.update_id`, `expo.updates.channel`
and `expo.updates.runtime_version`, so a regression can be tied to the update
that caused it. To pull one back, republish the previous good commit; the
newest update on the channel wins.

## Forcing an update

Two levers, both Convex environment variables on prod, so neither needs a
deploy or a build. The app reads them through `mobileApp.getVersionPolicy`
and `AppUpdateGate` (`src/components/AppUpdateGate.tsx`) enforces them. Only
builds that contain the gate obey them: 1.1.1 and earlier do not.

**Block an old native version.** For a change an over-the-air update cannot
carry (native code, an SDK bump, a backend change old builds would break on).
Once the new build is live in the store:

```sh
cd apps/backend
npx convex env set MOBILE_MIN_VERSION_IOS 1.2.0 --prod
npx convex env set MOBILE_MIN_VERSION_ANDROID 1.2.0 --prod
```

Anything older sees only "Update Grand Prix Picks" with a button to the App
Store (Android: the Discord beta). Open apps switch within seconds, because the
query is live. Raise it only after the store has the new version, or nobody can
comply. `npx convex env remove MOBILE_MIN_VERSION_IOS --prod` lifts it.

**Make an over-the-air update apply now.** By default an update lands on the
next cold start. For one that cannot wait, take the time before publishing,
then publish, then set the cut-off:

```sh
CUTOFF=$(date -u +%Y-%m-%dT%H:%M:%SZ)
pnpm --filter @grandprixpicks/mobile ota:production --message "Fix the duel sheet title"
(cd apps/backend && npx convex env set MOBILE_RELOAD_BUNDLES_BEFORE "$CUTOFF" --prod)
```

Every app running a bundle published before the cut-off downloads the newest
one and reloads, on launch or when it next comes to the foreground. The time
must come from **before** `ota:production`: a cut-off after the new bundle
would mark it stale too. The app records each cut-off it reloaded for, so a
mistake there costs one extra reload, not a loop. The usual fingerprint rule
still applies: builds the update cannot reach keep running what they have.

A value that does not parse is ignored rather than blocking everyone.

## Checking a release build on the Android emulator

```sh
npx expo prebuild -p android --clean
cd android && SENTRY_DISABLE_AUTO_UPLOAD=true ./gradlew :app:assembleRelease -PreactNativeArchitectures=arm64-v8a
```

It takes `.env.local`, so it talks to the dev backend, and it is signed with the
debug key, so `grandprixpicks.com` links do not open it on their own. Start the
emulator with `-gpu host`: without it even Android's own Settings app drops
every frame, and the app looks far slower than it is.

## Native projects are generated

`ios/` and `android/` are **not** in git. This app uses Continuous Native
Generation: `app.json` and `plugins/` are the whole source of truth, EAS runs
`expo prebuild` on its own servers for every build, and a local `pnpm ios` or
`npx expo run:ios` regenerates a local copy that nobody commits. Anything
hand-edited in `ios/` is lost on the next prebuild, so native config goes in
one of two places instead:

- `app.json`, for anything Expo has a key for. The privacy manifest lives in
  `ios.privacyManifests`; the icon, splash, entitlements (`usesAppleSignIn`,
  `associatedDomains`) and Info.plist keys already did.
- A config plugin in `plugins/`, for the rest. `withReleasePushEntitlements.cjs`
  gives the Release build its own entitlements file asking for the production
  APNs gateway. Debug and Release used to share one file asking for
  development, and a store build made from it registers sandbox tokens and
  silently delivers no notifications at all.

`ios/` used to be committed, and every prebuild (including the one `expo
run:ios` runs first) deleted the hand-maintained Release entitlements and
privacy manifest. The app icon also sat in the committed catalog as Expo's
blank placeholder long after `app.json` pointed at a real one.

`scripts/check-native-assets.mjs` runs as part of `pnpm lint`. It prebuilds
into a throwaway directory and fails if the result is missing the push
entitlement per configuration, Sign in with Apple, the associated domain, the
privacy manifest or the icon, or if `ios/` has been committed again. The icons
themselves are generated from the shared brand mark by
`apps/web/scripts/render-logo-png.mts --mobile`, so regenerate there rather than editing
PNGs.

A change to `app.json`, `plugins/` or a native dependency needs a new
development build (`eas build --profile development`) before the dev client can
see it; JavaScript-only changes do not.
