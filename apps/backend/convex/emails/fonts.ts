/**
 * Font stack for transactional email: Rubik, the site's typeface, for the
 * clients that honour a webfont, and the system font for the rest. Gmail and
 * Outlook strip webfonts, so the fallback is what most readers see. There is
 * no guarantee any webfont loads at all, so the fallbacks are not optional.
 */
const FALLBACK =
  'ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';

export const SANS = `"Rubik", ${FALLBACK}`;
