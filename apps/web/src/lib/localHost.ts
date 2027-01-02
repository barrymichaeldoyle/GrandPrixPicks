/**
 * A production build served from this machine, such as a Playwright run on
 * 127.0.0.1. `import.meta.env.PROD` is true there, so without this check its
 * failures reach Sentry as live, fatal ones (GRAND-PRIX-PICKS-3V).
 */
export function isLocalHost(hostname: string): boolean {
  return (
    hostname === 'localhost' ||
    hostname.endsWith('.localhost') ||
    hostname === '[::1]' ||
    /^127(?:\.\d{1,3}){3}$/.test(hostname)
  );
}
