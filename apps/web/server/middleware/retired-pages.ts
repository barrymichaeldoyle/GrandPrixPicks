import { defineHandler } from 'nitro';

import { retiredPageRedirect } from '../lib/retiredPages';

export default defineHandler((event) => {
  const location = retiredPageRedirect(new URL(event.req.url));
  if (location === null) {
    return;
  }
  return new Response(null, { status: 301, headers: { location } });
});
