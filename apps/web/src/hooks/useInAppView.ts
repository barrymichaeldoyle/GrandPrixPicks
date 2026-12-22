import { useLocation } from '@tanstack/react-router';

/**
 * The page is open inside the mobile app's in-app browser.
 *
 * The app links to Support, the legal pages, the results policy and the race
 * write-ups with `?app=1`. Those are reading pages; the site's chrome around
 * them offers sign-in and leagues, neither of which the app has. So the shell
 * drops.
 *
 * A query parameter, never a cookie: the CDN caches signed-out HTML keyed on
 * the URL, so a cookie-driven variant would be served to whoever came next.
 */
function isInAppView(searchStr: string): boolean {
  return new URLSearchParams(searchStr).get('app') === '1';
}

/**
 * Whether the page is open in the mobile app's in-app browser (`?app=1`).
 *
 * The shell already drops its chrome there. Pages use this for what is left
 * inside them that points back into the web app: a picks form or a button to
 * one, "Back to home". The player is a tap from the app's own picks, and
 * picking here would mean signing in to the website inside the app.
 */
export function useInAppView(): boolean {
  return useLocation({ select: (location) => isInAppView(location.searchStr) });
}
