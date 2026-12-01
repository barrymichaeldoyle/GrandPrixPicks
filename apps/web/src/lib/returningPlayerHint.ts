/**
 * A cookie that says "someone has been signed in on this browser", written by
 * the server so that it outlives Clerk's own.
 *
 * Clerk marks a signed-in browser with `__client_uat`, which its script writes
 * through `document.cookie`. WebKit deletes a script-written cookie seven days
 * after it was last written, on every iOS browser. The session itself lives
 * in an HttpOnly cookie on Clerk's host and survives. So an iPhone player who
 * stays away for more than a week comes back still signed in at Clerk, with
 * nothing on our origin to say so: the server renders the signed-out page, the
 * landing page never loads Clerk, and nothing finds the session until they
 * press Sign in.
 *
 * Seen in November 2026: two long-time players, both on iOS, both back after
 * 9 to 12 days, were given the landing page. One finished a Top 5 on it and
 * left without saving. When each later pressed save, Clerk had them signed in
 * within three seconds, with no code sent.
 *
 * A cookie set by a response header is not subject to that limit. This one
 * carries no identity and grants nothing: it only tells the page it is worth
 * loading Clerk to look for a session (`AppRuntimeBoundary`). It is cleared
 * when Clerk loads and finds none, and on sign-out.
 */
export const RETURNING_PLAYER_COOKIE = 'gpp_returning';

/** 400 days, the longest lifetime browsers honour. */
const MAX_AGE_SECONDS = 400 * 24 * 60 * 60;

export function returningPlayerSetCookie(): string {
  return `${RETURNING_PLAYER_COOKIE}=1; Path=/; Max-Age=${MAX_AGE_SECONDS}; Secure; SameSite=Lax`;
}

export function hasReturningPlayerHint(): boolean {
  if (typeof document === 'undefined') {
    return false;
  }
  return document.cookie
    .split(';')
    .some((entry) => entry.trim() === `${RETURNING_PLAYER_COOKIE}=1`);
}

export function clearReturningPlayerHint() {
  if (typeof document === 'undefined') {
    return;
  }
  document.cookie = `${RETURNING_PLAYER_COOKIE}=; Path=/; Max-Age=0; Secure; SameSite=Lax`;
}
