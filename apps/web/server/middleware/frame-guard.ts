import { defineHandler } from 'nitro';

/**
 * Only our own pages may show a page in a frame, so another site cannot lay
 * ours under a decoy and steal a click.
 */
export default defineHandler((event) => {
  event.res.headers.set('content-security-policy', "frame-ancestors 'self'");
  event.res.headers.set('x-frame-options', 'SAMEORIGIN');
});
