/**
 * Rampify's visit tracker (rampify.dev), which feeds its Traffic page.
 *
 * It keeps a visitor id in sessionStorage, so it loads only where PostHog may
 * keep a cookie: outside the EEA, the UK and Switzerland, or after the visitor
 * allows analytics cookies from the footer. `consent.ts` decides that and calls
 * this. Production host only, so local and preview visits stay out of it.
 */
const TRACKER_SRC = 'https://www.rampify.dev/tracker.js';
const SITE_ID = '23ac4ebe-b573-41ee-b954-37d43a9a03e9';
const PRODUCTION_HOST = 'grandprixpicks.com';

let loaded = false;

export function loadRampifyTracker() {
  if (
    loaded ||
    typeof document === 'undefined' ||
    window.location.hostname !== PRODUCTION_HOST
  ) {
    return;
  }
  loaded = true;
  const script = document.createElement('script');
  script.defer = true;
  script.src = TRACKER_SRC;
  script.dataset.siteId = SITE_ID;
  document.head.append(script);
}
