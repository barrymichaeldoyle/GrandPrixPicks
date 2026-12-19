/**
 * Recovering from HTML that names a bundle the deploy has since deleted.
 *
 * Public pages sit at Cloudflare's edge with a day of `stale-while-revalidate`
 * (`publicPageCacheHeaders.ts`). A production deploy purges them once Pages
 * reports it live (`.github/workflows/purge-edge-cache.yml`), but a visit in the
 * gap before that, or after a deploy that skipped the purge, can be served the
 * old HTML, whose hashed `/assets/` files no longer exist. `staleChunk.ts`
 * repairs a lazy chunk that fails that way, but it lives inside the entry
 * bundle: when the entry itself is the 404, nothing of the app runs, and the
 * visitor is left with a page that reads but cannot be used. Ahrefs found six
 * such pages on 2026-12-16, crawled nine hours after a deploy, before that
 * purge existed.
 *
 * Hence a few bytes inline in `<head>`. React hoists the stylesheet and
 * preload links above it, which is fine: an inline script runs the moment the
 * parser reaches it, and a 404 needs a network round trip to arrive. A failed
 * same-origin `/assets/` script, module preload or stylesheet reloads the page.
 * The request that served the stale copy has already started the edge's
 * background refresh, so the first reload waits a second for it; later ones
 * follow `staleChunk.ts`'s spacing in case the new assets are still reaching
 * this edge. At most three in a minute, counted in sessionStorage, and none at
 * all without it, since an uncounted reload could loop.
 */
export const STALE_ENTRY_RELOAD_KEY = 'gpp:stale-entry-reload-at';

const WINDOW_MS = 60_000;
const DELAYS_MS = [1_000, 3_000, 10_000];

export const STALE_ENTRY_RELOAD_SCRIPT = `(function(){var K=${JSON.stringify(STALE_ENTRY_RELOAD_KEY)},D=${JSON.stringify(DELAYS_MS)};function f(e){var t=e.target;if(!t||!t.tagName)return;var g=t.tagName,u=g==='SCRIPT'?t.src:g==='LINK'&&/^(modulepreload|preload|stylesheet)$/.test(t.rel)?t.href:'';if(!u)return;try{var p=new URL(u,location.href);if(p.origin!==location.origin||p.pathname.indexOf('/assets/')!==0)return}catch(_){return}window.removeEventListener('error',f,true);var n=Date.now(),m=null;try{m=JSON.parse(sessionStorage.getItem(K)||'null')}catch(_){}if(!m||typeof m.firstAt!=='number'||typeof m.count!=='number'||n-m.firstAt>${WINDOW_MS})m={firstAt:n,count:0};if(m.count>=D.length)return;var d=D[m.count];m.count++;try{sessionStorage.setItem(K,JSON.stringify(m))}catch(_){return}setTimeout(function(){location.reload()},d)}window.addEventListener('error',f,true)})()`;
