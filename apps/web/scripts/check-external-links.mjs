/**
 * Checks every outbound link written into the source still resolves.
 *
 *   pnpm --filter @grandprixpicks/web check:external-links [--verbose]
 *     [--crawl https://grandprixpicks.com] [--urls file.tsv]
 *
 * `--urls <file>` checks a list instead of the source (one `url<TAB>where` per
 * line), for URLs that live in data, such as every news story's source.
 *
 * `--crawl` also collects the outbound anchors from the SSR HTML of every
 * sitemap page, which picks up links stored in Convex (news sources) that the
 * source scan cannot see. Point it at prod for prod's data.
 *
 * Network-only, so hand-run and not part of `pnpm lint`: in CI it would fail
 * on someone else's outage. check:writeup-links and check:baku-sources cover
 * their own pages in more depth; this one is the sweep across everything else
 * (guides, line-up tracker, calendars, footer and social links, emails,
 * mobile), and it includes their URLs too so one run answers "is anything
 * dead".
 *
 * It reads URLs out of source text, so a URL built at runtime
 * (`https://flagcdn.com/w40/${code}.png`) is skipped, and so is anything that
 * is an API endpoint, an XML namespace or a test fixture rather than a link a
 * player can follow (SKIP_HOSTS).
 *
 * Each URL gets HEAD, then GET if HEAD is not a 2xx (plenty of sites refuse
 * HEAD), with a browser user agent, redirects followed and a retry for
 * anything that is not a clean answer. Results are sorted into:
 *
 *   dead       404 / 410 / the domain no longer resolves / redirect loop
 *   home       a deep link that now lands on the site's home page: usually a
 *              removed article (a soft 404), worth a look
 *   blocked    401 / 403 / 429 / a Cloudflare challenge: the site refuses
 *              scripts, which says nothing about whether the page is there
 *   transient  5xx or a timeout, after retries
 *
 * For anything not ok it asks the Wayback Machine for the closest snapshot, so
 * a dead citation comes with its archive replacement. Only dead and home exit
 * non-zero: a blocked site needs a person with a browser, not a red build.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import process from 'node:process';

const ROOT = resolve(import.meta.dirname, '../../..');
const VERBOSE = process.argv.includes('--verbose');

const SCAN_DIRS = [
  'apps/web/src',
  'apps/web/server',
  'apps/backend/convex',
  'apps/mobile/src',
  'packages/shared/src',
];
const SKIP_DIRS = new Set(['_generated', 'node_modules', '__snapshots__']);
const SOURCE_FILE = /\.(ts|tsx|mts|mjs|js)$/;
const TEST_FILE = /\.(test|spec|stories)\.(ts|tsx)$/;

/** Hosts that are not a page a player follows. */
const SKIP_HOSTS = [
  /^localhost$/,
  /^127\./,
  /^\d+$/,
  /(^|\.)example(\.com)?$/,
  /\.invalid$/,
  /@/,
  /^schema\.org$/,
  /(^|\.)w3\.org$/,
  /(^|\.)sitemaps\.org$/,
  /^api\./,
  /posthog\.com$/,
  /^exp\.host$/,
  /^fonts\.googleapis\.com$/,
  /^i\.pravatar\.cc$/,
  /^img\.clerk\.com$/,
  /\.convex\.cloud$/,
  /^pubsubhubbub\.appspot\.com$/,
  /^calendar\.google\.com$/,
  /^f1store\d*\.formula1\.com$/, // referrer allow-list, not links
  /^usf1store\.formula1\.com$/,
  /^discord\.com$/, // only webhook endpoints in code, plus the invite (checked below)
  /^grandprixpicks\.com$/, // our own pages: internal links, not this check
];
/** Skipped by host above but still a link a player can click. */
const KEEP_URLS = new Set(['https://discord.com/invite/c7YHSNE4Te']);
/** Endpoints and namespaces on hosts that are otherwise real sites. */
const SKIP_URL = [
  /^https?:\/\/www\.youtube\.com\/(xml\/schemas|oembed|feeds)\b/,
];
/** Deep links that land on a home page by design (affiliate front-page link). */
const HOME_BY_DESIGN = new Set(['https://f1.pxf.io/c/1208040/852471/11910']);

const USER_AGENT =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const HEADERS = {
  'user-agent': USER_AGENT,
  accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'accept-language': 'en-GB,en;q=0.9',
};
const TIMEOUT_MS = 20_000;
const ATTEMPTS = 3;
const CONCURRENCY = 6;

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (SKIP_DIRS.has(name)) continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path, out);
    else if (SOURCE_FILE.test(name) && !TEST_FILE.test(name)) out.push(path);
  }
  return out;
}

/** Trim what a regex over source text drags along: punctuation, and a closing
 *  paren that belongs to the surrounding code rather than the URL (Wikimedia
 *  file names carry balanced parens of their own). */
function clean(raw) {
  let url = raw.replace(/[.,;:!?'"]+$/, '');
  while (url.endsWith(')')) {
    const opens = url.split('(').length - 1;
    const closes = url.split(')').length - 1;
    if (closes <= opens) break;
    url = url.slice(0, -1).replace(/[.,;:]+$/, '');
  }
  return url;
}

function extract() {
  const found = new Map();
  for (const dir of SCAN_DIRS) {
    for (const file of walk(join(ROOT, dir))) {
      const src = readFileSync(file, 'utf8');
      for (const m of src.matchAll(/https?:\/\/[^\s'"`<>\\{}]+/g)) {
        const end = m.index + m[0].length;
        // A template literal: the URL is finished at runtime.
        if (src.startsWith('{', end) && m[0].endsWith('$')) continue;
        // A placeholder (`.../decision-document/...`) or a prefix test.
        if (m[0].endsWith('...')) continue;
        if (/startsWith\(\s*['"`]$/.test(src.slice(m.index - 20, m.index)))
          continue;
        const url = clean(m[0]);
        let host;
        try {
          const parsed = new URL(url);
          if (parsed.username) continue; // `https://real.com@evil.com`: a test case
          host = parsed.hostname;
        } catch {
          continue;
        }
        if (!host.includes('.') && !/^localhost$/.test(host)) continue;
        if (!KEEP_URLS.has(url)) {
          if (SKIP_HOSTS.some((re) => re.test(host))) continue;
          if (SKIP_URL.some((re) => re.test(url))) continue;
        }
        const line = src.slice(0, m.index).split('\n').length;
        const where = `${relative(ROOT, file)}:${line}`;
        found.set(url, [...(found.get(url) ?? []), where]);
      }
    }
  }
  return found;
}

async function request(url, method) {
  const res = await fetch(url, {
    method,
    headers: HEADERS,
    redirect: 'follow',
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  // Don't download bodies we do not read.
  await res.body?.cancel().catch(() => {});
  return res;
}

function classify(url, res) {
  const { status } = res;
  if (status >= 200 && status < 300) {
    const from = new URL(url);
    const to = new URL(res.url);
    const deep = from.pathname.replace(/\/$/, '').split('/').length > 2;
    const landedHome =
      to.pathname === '/' || /^\/[a-z]{2}(-[a-z]{2})?\/?$/.test(to.pathname);
    return deep && landedHome && !HOME_BY_DESIGN.has(url) ? 'home' : 'ok';
  }
  if (status === 404 || status === 410) return 'dead';
  if (res.headers.get('cf-mitigated') === 'challenge') return 'blocked';
  if ([401, 403, 429, 999].includes(status)) return 'blocked';
  return 'transient';
}

async function check(url) {
  let last = { kind: 'transient', status: 'no attempt', finalUrl: url };
  for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
    try {
      let res = await request(url, 'HEAD');
      if (res.status < 200 || res.status >= 300)
        res = await request(url, 'GET');
      const kind = classify(url, res);
      last = { kind, status: res.status, finalUrl: res.url };
      if (kind === 'ok' || kind === 'home') return last;
      // A 404 is an answer; only retry the ones that might change.
      if (kind === 'dead' && attempt >= 2) return last;
    } catch (error) {
      const cause = error?.cause?.code ?? error?.cause?.message ?? error?.name;
      if (cause === 'ENOTFOUND') {
        return { kind: 'dead', status: 'DNS: domain gone', finalUrl: url };
      }
      const loop = /redirect/i.test(
        String(error?.cause?.message ?? error?.message),
      );
      last = {
        kind: loop ? 'dead' : 'transient',
        status: loop ? 'redirect loop' : String(cause),
        finalUrl: url,
      };
      if (loop) return last;
    }
    await new Promise((r) => setTimeout(r, 1500 * attempt));
  }
  return last;
}

async function wayback(url) {
  try {
    const res = await fetch(
      `https://archive.org/wayback/available?url=${encodeURIComponent(url)}`,
      { signal: AbortSignal.timeout(TIMEOUT_MS) },
    );
    const json = await res.json();
    const snap = json?.archived_snapshots?.closest;
    return snap?.available ? snap.url : null;
  } catch {
    return null;
  }
}

/** Outbound anchors in the server-rendered HTML of every sitemap page. This
 *  is the half the source scan cannot see: links that live in Convex data,
 *  like a news story's source. */
async function crawl(found, base) {
  const sitemap = await (await fetch(`${base}/sitemap.xml`)).text();
  const paths = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(
    (m) => new URL(m[1]).pathname,
  );
  let i = 0;
  await Promise.all(
    Array.from({ length: 4 }, async () => {
      while (i < paths.length) {
        const path = paths[i++];
        let html;
        try {
          const res = await fetch(`${base}${path}`, {
            signal: AbortSignal.timeout(TIMEOUT_MS),
          });
          html = await res.text();
        } catch {
          console.warn(`  could not fetch ${path}`);
          continue;
        }
        const body = html.replace(/<script\b[\s\S]*?<\/script>/gi, ' ');
        for (const m of body.matchAll(
          /<a\b[^>]*\shref="(https?:\/\/[^"]+)"/gi,
        )) {
          const url = m[1].replace(/&amp;/g, '&');
          let parsed;
          try {
            parsed = new URL(url);
          } catch {
            continue;
          }
          if (parsed.origin === base) continue;
          if (
            !KEEP_URLS.has(url) &&
            SKIP_HOSTS.some((re) => re.test(parsed.hostname))
          )
            continue;
          const where = `page ${path}`;
          const list = found.get(url) ?? [];
          if (!list.includes(where)) found.set(url, [...list, where]);
        }
      }
    }),
  );
  console.log(`crawled ${paths.length} sitemap pages on ${base}`);
}

const urlsArg = process.argv.indexOf('--urls');
const found = urlsArg === -1 ? extract() : new Map();
if (urlsArg !== -1) {
  // `url<TAB>where` per line: URLs pulled from data rather than source.
  for (const line of readFileSync(process.argv[urlsArg + 1], 'utf8').split(
    '\n',
  )) {
    const [url, where = 'list'] = line.trim().split('\t');
    if (url) found.set(url, [...(found.get(url) ?? []), where]);
  }
}
const crawlArg = process.argv.indexOf('--crawl');
if (crawlArg !== -1) {
  await crawl(
    found,
    (process.argv[crawlArg + 1] ?? 'https://grandprixpicks.com').replace(
      /\/$/,
      '',
    ),
  );
}
const urls = [...found.keys()].sort();
console.log(`${urls.length} distinct outbound URLs\n`);

const results = new Map();
let next = 0;
await Promise.all(
  Array.from({ length: CONCURRENCY }, async () => {
    while (next < urls.length) {
      const url = urls[next++];
      const result = await check(url);
      if (result.kind !== 'ok') result.archive = await wayback(url);
      results.set(url, result);
      if (VERBOSE || result.kind !== 'ok') {
        console.log(
          `  ${result.kind.padEnd(9)} ${String(result.status).padEnd(4)} ${url}`,
        );
      }
    }
  }),
);

const groups = { dead: [], home: [], blocked: [], transient: [] };
for (const url of urls) {
  const r = results.get(url);
  if (r.kind !== 'ok') groups[r.kind].push(url);
}

const okCount = urls.length - Object.values(groups).flat().length;
console.log(`\n${okCount} ok`);
for (const [kind, list] of Object.entries(groups)) {
  if (list.length === 0) continue;
  console.log(`\n${list.length} ${kind}:`);
  for (const url of list) {
    const r = results.get(url);
    console.log(`  ${url}\n    status:  ${r.status}`);
    if (r.finalUrl !== url) console.log(`    landed:  ${r.finalUrl}`);
    console.log(`    archive: ${r.archive ?? 'none'}`);
    const where = found.get(url);
    for (const w of where.slice(0, 3)) console.log(`    in:      ${w}`);
    if (where.length > 3)
      console.log(`    in:      and ${where.length - 3} more`);
  }
}

process.exit(groups.dead.length + groups.home.length > 0 ? 1 : 0);
