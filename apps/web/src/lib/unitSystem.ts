import {
  detectUnitSystem,
  isUnitSystem,
  type UnitSystem,
} from '@grandprixpicks/shared/units';

/**
 * The units a signed-in player's weather was last shown in, so the next server
 * render can print the same figures the browser will.
 *
 * It carries the *resolved* system (a saved choice or the browser's detected
 * one), written by `UnitSystemProvider` once `users.me` has loaded. Without
 * it the server only has `Accept-Language` to go on, which matches the
 * browser's own detection but not a choice saved in settings.
 *
 * Script-written, so WebKit drops it after seven days without a visit. The
 * server then falls back to `Accept-Language`, and a saved choice that
 * differs is applied a moment after hydration rather than in the HTML.
 */
const UNIT_SYSTEM_COOKIE = 'gpp_units';

/** 400 days, the longest lifetime browsers honour. */
const MAX_AGE_SECONDS = 400 * 24 * 60 * 60;

export function readUnitSystemCookie(
  cookieHeader: string | null | undefined,
): UnitSystem | null {
  for (const entry of (cookieHeader ?? '').split(';')) {
    const separator = entry.indexOf('=');
    if (
      separator < 0 ||
      entry.slice(0, separator).trim() !== UNIT_SYSTEM_COOKIE
    ) {
      continue;
    }
    const value = entry.slice(separator + 1).trim();
    return isUnitSystem(value) ? value : null;
  }
  return null;
}

export function writeUnitSystemCookie(units: UnitSystem): void {
  if (typeof document === 'undefined') {
    return;
  }
  if (readUnitSystemCookie(document.cookie) === units) {
    return;
  }
  document.cookie = `${UNIT_SYSTEM_COOKIE}=${units}; Path=/; Max-Age=${MAX_AGE_SECONDS}; Secure; SameSite=Lax`;
}

/**
 * The language range an `Accept-Language` header prefers most: the browser's
 * `navigator.language`, as the server sees it.
 */
export function preferredLanguage(
  acceptLanguage: string | null | undefined,
): string | null {
  let best: { tag: string; q: number } | null = null;
  for (const part of (acceptLanguage ?? '').split(',')) {
    const [rawTag, ...params] = part.trim().split(';');
    const tag = rawTag?.trim();
    if (!tag || tag === '*') {
      continue;
    }
    const qParam = params.find((param) => param.trim().startsWith('q='));
    const q = qParam ? Number(qParam.trim().slice(2)) : 1;
    if (Number.isFinite(q) && (best === null || q > best.q)) {
      best = { tag, q };
    }
  }
  return best?.tag ?? null;
}

/**
 * The units a server render uses.
 *
 * Signed out is always metric. Those documents are stored at Cloudflare's edge
 * and served to every signed-out visitor (`publicPageCacheHeaders.ts`), and
 * Cloudflare does not vary its cache on a header, so a per-visitor figure
 * would be handed to the next visitor. The client keeps signed-out pages on
 * metric too, so nothing changes after hydration.
 *
 * Signed in, the document is `private, no-store` (`ssrCacheHeaders.ts`, which
 * reads the same Clerk cookie), so it can be the player's own: the cookie the
 * client last wrote, else the browser's preferred language.
 */
export function resolveServerUnitSystem({
  isSignedIn,
  cookieHeader,
  acceptLanguage,
}: {
  isSignedIn: boolean;
  cookieHeader: string | null | undefined;
  acceptLanguage: string | null | undefined;
}): UnitSystem {
  if (!isSignedIn) {
    return 'metric';
  }
  return (
    readUnitSystemCookie(cookieHeader) ??
    detectUnitSystem(preferredLanguage(acceptLanguage))
  );
}

/** What "browser default" resolves to in this browser. */
export function browserUnitSystem(): UnitSystem {
  if (typeof navigator === 'undefined') {
    return 'metric';
  }
  return detectUnitSystem(navigator.language);
}
