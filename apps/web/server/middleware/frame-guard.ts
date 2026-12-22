import { defineHandler } from 'nitro';

import { isBareRoute } from '@/lib/bareRoutes';

/**
 * Only our own pages may show a page in a frame, so another site cannot lay
 * ours under a decoy and steal a click. The creator-poll pages are built to be
 * embedded on someone else's site, so they are left open.
 *
 * Keyed on the path alone: these documents are edge-cached by URL.
 */
export default defineHandler((event) => {
  if (isBareRoute(new URL(event.req.url).pathname)) {
    return;
  }
  event.res.headers.set('content-security-policy', "frame-ancestors 'self'");
  event.res.headers.set('x-frame-options', 'SAMEORIGIN');
});
