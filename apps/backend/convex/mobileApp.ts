import { v } from 'convex/values';

import { query } from './_generated/server';

/**
 * What the mobile app checks on launch and on every return to the foreground
 * (`apps/mobile/src/components/AppUpdateGate.tsx`). Each value is a Convex
 * environment variable, so it changes without a deploy:
 *
 * - `MOBILE_MIN_VERSION_IOS` / `MOBILE_MIN_VERSION_ANDROID`: a native app
 *   version below this is blocked behind an update screen. For changes an
 *   over-the-air update cannot carry (native code, an SDK bump).
 * - `MOBILE_RELOAD_BUNDLES_BEFORE`: an ISO time. An app running a JavaScript
 *   bundle published before it fetches the newest one and reloads at once,
 *   instead of on its next cold start.
 *
 * A value that does not parse is ignored: a typo must never lock every player
 * out. Full procedure in `apps/mobile/RELEASE.md`.
 */
export const getVersionPolicy = query({
  args: {},
  returns: v.object({
    minimumVersion: v.object({
      ios: v.union(v.string(), v.null()),
      android: v.union(v.string(), v.null()),
    }),
    reloadBundlesBefore: v.union(v.number(), v.null()),
  }),
  handler: async () =>
    versionPolicy({
      ios: process.env.MOBILE_MIN_VERSION_IOS,
      android: process.env.MOBILE_MIN_VERSION_ANDROID,
      reloadBefore: process.env.MOBILE_RELOAD_BUNDLES_BEFORE,
    }),
});

const VERSION = /^\d+(\.\d+){0,2}$/;

function version(value?: string) {
  const trimmed = value?.trim();
  return trimmed && VERSION.test(trimmed) ? trimmed : null;
}

/** The body of {@link getVersionPolicy}, with the variables passed in for tests. */
export function versionPolicy(raw: {
  ios?: string;
  android?: string;
  reloadBefore?: string;
}) {
  const reloadAt = raw.reloadBefore ? Date.parse(raw.reloadBefore.trim()) : NaN;
  return {
    minimumVersion: { ios: version(raw.ios), android: version(raw.android) },
    reloadBundlesBefore: Number.isFinite(reloadAt) ? reloadAt : null,
  };
}
