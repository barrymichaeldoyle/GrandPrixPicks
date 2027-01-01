#!/usr/bin/env node

/**
 * gpp: operator CLI for Grand Prix Picks, built for agents first.
 *
 * Every command prints the fewest lines that answer the question, and takes
 * `--json` for the full return value. Writes rehearse by default and need
 * `--apply`, so the safe call is the short one. See `docs/gpp-cli.md`.
 */

import { spawnSync } from 'node:child_process';
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { pathToFileURL } from 'node:url';

// The one list of story topics. Node runs the TypeScript file directly.
import { NEWS_TOPICS } from '../packages/shared/src/newsTopics.ts';
import { teams as TEAM_COLORS } from '../packages/shared/src/tokens.ts';
import { checkCall } from './convex-args.mjs';
import { findDuplicates } from './news-duplicates.mjs';
import { suggestStoryTeam } from './news-team.mjs';
import { findOffSeason } from './off-season.mjs';

const repoRoot = path.resolve(import.meta.dirname, '..');
const backendDir = path.join(repoRoot, 'apps/backend');

// In a cloud routine, prod Convex is reached through the network-secret
// proxy named by HTTPS_PROXY. Node's own fetch ignores that variable unless
// NODE_USE_ENV_PROXY is set at startup, and a fetch that goes round the
// proxy reaches Convex with the placeholder key: HTTP 401 (the 25 Nov 2026
// morning sweep could not read the function spec). Restart once with it set.
if (
  process.env.GPP_CONVEX_PROXY_URL &&
  !process.env.NODE_USE_ENV_PROXY &&
  (process.env.HTTPS_PROXY || process.env.https_proxy)
) {
  const child = spawnSync(
    process.execPath,
    ['--disable-warning=UNDICI-EHPA', ...process.argv.slice(1)],
    {
      stdio: 'inherit',
      env: { ...process.env, NODE_USE_ENV_PROXY: '1' },
    },
  );
  process.exit(child.status ?? 1);
}

const HELP = `gpp <command> [args] [--prod] [--json]

  race [slug]                     weekend at a glance (default: current weekend, or the off-season)
  news list [slug|global]         one line per item, retracted included (default: as race;
                                  global news in the off-season, last 30 days or --days N)
  news show <slug|global> <key>   one item in full
  news scan [slug]                unfiled F1 stories from RSS, clustered and ranked (default: as race)
                                  --days N  window   --all  include noise and covered
  news social <selection.json>|check  preview selected X posts or check queued news
                                  --apply schedules posts and cancels stale queued news
  news publish <file.json>        dry run; --apply to publish (object or array, run in order)
  news retract <slug> <key>       shows the item; --apply to retract
  news move <from> <to> <key>...  dry run; --apply to move
  social stats [--days N]         X posts sent in the window, by kind: impressions, likes, reposts
  page <url|/path>                SSR text of a page (/path = localhost:3000, --prod = live)
                                  --grep <regex>  only matching lines   --full  no truncation
                                  also lists X posts embedded in the page (for quote posts)
  run <module:fn> [json]          any Convex function, args checked against the live spec first
                                  queries run; mutations and actions on --prod need --apply
  schema [table...]               Convex tables and indexes, or one table's fields (--full keeps comments)
  usage [--days N]                tool-output cost of recent Claude Code sessions here
                                  --skill <name>  sessions that ran it   --session <id,...>  by id prefix

Flags: --prod targets production Convex. --json prints the raw result.
In publish files, sourcePublishedAt and feedVisibleAt may be ISO timestamps (prefer an explicit offset).
A story about no race takes "global": true instead of raceSlug and affectsSessions.
Every story takes a "topic": ${NEWS_TOPICS.join(', ')}.`;

// ---------------------------------------------------------------------------
// args

function parseArgs(argv) {
  const positional = [];
  const flags = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--') {
      continue;
    }
    if (arg.startsWith('--')) {
      const name = arg.slice(2);
      const next = argv[i + 1];
      if (
        ['grep', 'days', 'skill', 'session'].includes(name) &&
        next !== undefined
      ) {
        flags[name] = next;
        i++;
      } else {
        flags[name] = true;
      }
    } else {
      positional.push(arg);
    }
  }
  return { positional, flags };
}

function fail(message) {
  console.error(`gpp: ${message}`);
  process.exit(1);
}

// ---------------------------------------------------------------------------
// convex

// Names, never values: these end up in error output that agents paste around.
function missingProdCredentials() {
  return ['CONVEX_DEPLOY_KEY', 'CONVEX_DEPLOYMENT'].every(
    (name) => !process.env[name],
  );
}

const PROD_CREDENTIALS_HINT =
  'For --prod, set CONVEX_DEPLOY_KEY (or CONVEX_DEPLOYMENT) in the environment.';

function convexRun(fn, args, { prod }) {
  // Claude's network-secret proxy attaches the real admin credential after
  // the request leaves the VM. Never put that credential in the prompt/env.
  const proxyUrl = process.env.GPP_CONVEX_PROXY_URL;
  if (
    proxyUrl &&
    (!prod || proxyUrl !== 'https://cheery-tern-274.convex.cloud')
  ) {
    fail(
      'Network-secret Convex access is restricted to Grand Prix Picks production.',
    );
  }
  // The backend's own convex binary, run from its directory so it picks up
  // apps/backend/.env.local, the same as `pnpm dev:backend`.
  const convexBin = path.join(backendDir, 'node_modules/.bin/convex');
  const result = spawnSync(
    convexBin,
    [
      'run',
      fn,
      JSON.stringify(args),
      '--typecheck',
      'disable',
      '--codegen',
      'disable',
      ...(proxyUrl
        ? ['--url', proxyUrl, '--admin-key', 'cloud-network-secret']
        : prod
          ? ['--prod']
          : []),
    ],
    { cwd: backendDir, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 },
  );
  // A spawn failure (binary missing, not executable) leaves status, stdout
  // and stderr all null and puts the cause in result.error. Without this
  // check it reads as a failed function call that printed "null null".
  if (result.error) {
    const relBin = path.relative(repoRoot, convexBin);
    const reason =
      result.error.code === 'ENOENT'
        ? `convex CLI not found at ${relBin}. Run pnpm install first.`
        : `could not start the convex CLI at ${relBin}: ${result.error.message}`;
    fail(
      `${fn}: ${reason}` +
        (prod && missingProdCredentials() ? `\n${PROD_CREDENTIALS_HINT}` : ''),
    );
  }
  if (result.status !== 0) {
    const raw = `${result.stderr ?? ''}\n${result.stdout ?? ''}`;
    if (/No CONVEX_DEPLOYMENT set/i.test(raw)) {
      fail(
        `${fn}: no Convex deployment configured.\n` +
          (prod
            ? PROD_CREDENTIALS_HINT
            : 'For dev, run `pnpm dev:backend` once so apps/backend/.env.local has CONVEX_DEPLOYMENT.'),
      );
    }
    if (/Could not find (public )?function/i.test(raw)) {
      fail(
        `${fn} is not on ${prod ? 'prod' : 'dev'} yet. A push to main deploys it` +
          (prod ? '.' : '; for dev, keep `pnpm dev:backend` running.'),
      );
    }
    // Keep the message, drop the validator dump and stack frames.
    const lines = raw
      .split('\n')
      .map((line) => line.trimEnd())
      .filter(
        (line) =>
          line &&
          !/^\s+at /.test(line) &&
          !/^(Validator|Object):/.test(line) &&
          !line.startsWith('✖ Failed to run'),
      )
      .map((line) =>
        line.replace(/^Error: \[Request ID: \w+\] Server Error$/, ''),
      )
      .filter(Boolean);
    fail(
      `${fn} failed${prod ? ' on prod' : ''}:\n${lines.slice(0, 6).join('\n')}`,
    );
  }
  const out = result.stdout.trim();
  if (!out) {
    return null;
  }
  try {
    return JSON.parse(out);
  } catch {
    return out;
  }
}

// ---------------------------------------------------------------------------
// run: any function, args checked before they reach the deployment

const SPEC_TTL = 10 * 60 * 1000;

function specCacheFile({ prod }) {
  const target = process.env.GPP_CONVEX_PROXY_URL
    ? 'proxy'
    : prod
      ? 'prod'
      : 'dev';
  return path.join(tmpdir(), `gpp-function-spec-${target}.json`);
}

async function fetchFunctionSpec({ prod }) {
  const proxyUrl = process.env.GPP_CONVEX_PROXY_URL;
  if (proxyUrl) {
    // `convex function-spec` takes no --url, so ask the system query it uses
    // directly. The network-secret proxy swaps in the real admin key.
    const response = await fetch(`${proxyUrl}/api/query`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Convex cloud-network-secret',
      },
      body: JSON.stringify({
        path: '_system/cli/modules:apiSpec',
        args: {},
        format: 'json',
      }),
    });
    const body = await response.json().catch(() => null);
    if (!response.ok || body?.status !== 'success') {
      throw new Error(
        `HTTP ${response.status}${body?.errorMessage ? `: ${body.errorMessage}` : ''}`,
      );
    }
    return { functions: body.value };
  }
  const convexBin = path.join(backendDir, 'node_modules/.bin/convex');
  const result = spawnSync(
    convexBin,
    ['function-spec', ...(prod ? ['--prod'] : [])],
    { cwd: backendDir, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 },
  );
  if (result.error || result.status !== 0) {
    throw new Error(
      result.error?.message ??
        (result.stderr || result.stdout || '').trim().split('\n')[0],
    );
  }
  return JSON.parse(result.stdout);
}

async function functionSpec(flags, { fresh = false } = {}) {
  const file = specCacheFile(flags);
  if (!fresh) {
    try {
      if (Date.now() - statSync(file).mtimeMs < SPEC_TTL) {
        return { spec: JSON.parse(readFileSync(file, 'utf8')), cached: true };
      }
    } catch {
      // No usable cache: fetch it.
    }
  }
  let spec;
  try {
    spec = await fetchFunctionSpec(flags);
  } catch (error) {
    // Fail closed: an unchecked call is the thing this command exists to stop.
    fail(
      `could not read the function spec from ${flags.prod ? 'prod' : 'dev'}, so the args cannot be checked: ${error.message}`,
    );
  }
  try {
    writeFileSync(file, JSON.stringify(spec));
  } catch {
    // The cache is only a speed-up.
  }
  return { spec, cached: false };
}

async function runCommand(name, json, flags) {
  if (!name || !name.includes(':')) {
    fail(
      'run <module:function> [json args]   e.g. gpp run races:listRaces \'{"season":2026}\' --prod',
    );
  }
  let args = {};
  if (json !== undefined) {
    try {
      args = JSON.parse(json);
    } catch (error) {
      fail(`args are not valid JSON: ${error.message}`);
    }
  }
  let { spec, cached } = await functionSpec(flags);
  let check = checkCall(spec, name, args);
  if (check.error && cached) {
    // A deploy since the spec was cached can add a function or an argument.
    ({ spec } = await functionSpec(flags, { fresh: true }));
    check = checkCall(spec, name, args);
  }
  if (check.error) {
    fail(check.error.join('\n'));
  }
  const target = flags.prod ? 'prod' : 'dev';
  if (check.fn.functionType !== 'Query' && flags.prod && !flags.apply) {
    console.log(
      `would run ${check.fn.functionType.toLowerCase()} ${name} on ${target} with ${JSON.stringify(args)}\nargs check out; --apply to run it`,
    );
    return;
  }
  const result = convexRun(name, args, flags);
  console.log(
    typeof result === 'string' ? result : JSON.stringify(result, null, 2),
  );
}

// ---------------------------------------------------------------------------
// formatting

const DAY = 24 * 60 * 60 * 1000;
// How long after a filed item's source a matching story must first break to
// count as a development of it rather than the same report from elsewhere.
const FOLLOW_UP_AFTER = 12 * 60 * 60 * 1000;
const BROWSER_AGENT =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36';

function when(ms) {
  if (ms == null) {
    return '-';
  }
  const d = new Date(ms);
  const stamp = d
    .toUTCString()
    .replace(/^(\w+), (\d+) (\w+) \d+ (\d+:\d+):\d+ GMT$/, '$1 $2 $3 $4Z');
  return `${stamp} (${relative(ms)})`;
}

function relative(ms) {
  const diff = ms - Date.now();
  const abs = Math.abs(diff);
  const text =
    abs >= DAY
      ? `${Math.round(abs / DAY)}d`
      : abs >= 3600_000
        ? `${Math.round(abs / 3600_000)}h`
        : `${Math.max(1, Math.round(abs / 60_000))}m`;
  return diff >= 0 ? `in ${text}` : `${text} ago`;
}

function day(ms) {
  return ms == null ? '-' : new Date(ms).toISOString().slice(0, 10);
}

function pad(value, width) {
  const s = String(value);
  return s.length >= width ? s : s + ' '.repeat(width - s.length);
}

// ---------------------------------------------------------------------------
// race

/**
 * The weekend a command means when it names none: the one players are on, or
 * the off-season between the last race and a season that has not opened.
 */
function currentWeekend(flags) {
  const state = convexRun('ops:raceState', {}, flags);
  if (state) {
    return { state, offSeason: null };
  }
  const offSeason = findOffSeason(
    convexRun('races:listRaces', {}, flags) ?? [],
  );
  if (!offSeason) {
    fail('no races on the calendar');
  }
  return { state: null, offSeason };
}

function printOffSeason({ lastRace, nextRace, picksOpenAt }) {
  function row(label, race) {
    console.log(
      race
        ? `${label}: ${race.slug}  ${race.name} · R${race.round} · ${race.status} · start ${when(race.raceStartAt)}`
        : `${label}: none on the calendar`,
    );
  }
  console.log('off-season: no race weekend is open');
  row('last race', lastRace);
  row('next race', nextRace);
  if (picksOpenAt) {
    console.log(`weekend picks open: ${when(picksOpenAt)}`);
  }
}

function raceCommand(slug, flags) {
  let state;
  if (slug) {
    state = convexRun('ops:raceState', { raceSlug: slug }, flags);
  } else {
    const weekend = currentWeekend(flags);
    if (weekend.offSeason) {
      if (flags.json) {
        console.log(JSON.stringify({ offSeason: weekend.offSeason }, null, 2));
      } else {
        printOffSeason(weekend.offSeason);
      }
      return;
    }
    state = weekend.state;
  }
  if (flags.json) {
    return console.log(JSON.stringify(state, null, 2));
  }
  if (!state) {
    fail(`no race "${slug}"`);
  }

  console.log(
    `${state.slug}  ${state.name} · R${state.round} · ${state.status}` +
      `${state.hasSprint ? ' · sprint' : ''} · start ${when(state.raceStartAt)}`,
  );
  console.log(
    `${pad('session', 13)}${pad('lock', 30)}${pad('top5', 6)}${pad('h2h', 5)}result`,
  );
  for (const s of state.sessions) {
    let result = '-';
    if (s.result) {
      const r = s.result;
      const bits = [
        `${r.scoringStatus ?? 'published'} ${day(r.publishedAt)}`,
        `scored ${r.scored}`,
      ];
      if (r.amendedAt) {
        bits.push(`amended ${day(r.amendedAt)}`);
      }
      if (r.nextRecheckAt) {
        bits.push(`recheck ${relative(r.nextRecheckAt)}`);
      }
      if (r.lastRecheckError) {
        bits.push(`ERR ${r.lastRecheckError.slice(0, 60)}`);
      }
      result = bits.join(' · ');
    }
    console.log(
      `${pad(s.session, 13)}${pad(when(s.lockAt), 30)}${pad(s.top5Pickers, 6)}${pad(s.h2hPickers, 5)}${result}`,
    );
  }
  const n = state.news;
  console.log(
    `news: ${n.active} active, ${n.retracted} retracted, ${n.held} held for feed`,
  );
  // The app's own X posts for this weekend (apps/backend/convex/socialPosts.ts).
  // A failed or stuck row is the one thing here that wants a human.
  if (state.social?.length) {
    const needsAttention = (p) =>
      p.status === 'failed' || p.status === 'creating';
    console.log(
      `x posts: ${state.social
        .map(
          (p) =>
            `${p.session} ${p.kind} ${p.status}${needsAttention(p) ? ` !! ${p.error ?? 'inspect'}` : ''}`,
        )
        .join(' · ')}`,
    );
  }
}

// ---------------------------------------------------------------------------
// news

function newsRow(item) {
  const mark = item.active ? '✓' : '✗';
  const cat =
    item.category === 'general'
      ? 'general'
      : `pick[${item.affectsSessions.join(',')}]`;
  const extras = [item.topic ?? 'no topic'];
  if (item.driverCodes.length) {
    extras.push(item.driverCodes.join(','));
  }
  if (!item.feedSelected) {
    extras.push('no-feed');
  } else if (item.feedVisibleAt && item.feedVisibleAt > Date.now()) {
    extras.push(`feed ${relative(item.feedVisibleAt)}`);
  }
  if (!item.writeUpSelected) {
    extras.push('no-writeup');
  }
  if (item.gridRows) {
    extras.push(`grid ${item.gridRows}`);
  }
  if (item.hasImage) {
    extras.push('img');
  }
  extras.push(`${item.sourceName} ${day(item.sourcePublishedAt)}`);
  return `${mark} ${item.key}  ${cat}  ${extras.join(' · ')}\n    ${item.headline}`;
}

// Stories about no race live in their own table, which no slug reaches.
const GLOBAL = 'global';

function globalNewsList(flags) {
  const items =
    convexRun('globalNews:listForOperators', {}, flags)?.items ?? [];
  if (flags.json) {
    return console.log(JSON.stringify({ items }, null, 2));
  }
  const days = Number(flags.days ?? 30);
  const recent = items.filter((i) => i.publishedAt >= Date.now() - days * DAY);
  const active = recent.filter((i) => i.active).length;
  console.log(
    `global news · last ${days} days · ${active} active, ${recent.length - active} retracted` +
      (items.length > recent.length
        ? ` · ${items.length - recent.length} older (--days N)`
        : ''),
  );
  for (const item of recent) {
    const extras = [
      item.topic ?? 'no topic',
      item.team,
      `${item.sourceName} ${day(item.sourcePublishedAt)}`,
    ].filter(Boolean);
    console.log(
      `${item.active ? '✓' : '✗'} ${item.key}  ${extras.join(' · ')}\n    ${item.headline}`,
    );
  }
}

function newsList(slug, flags) {
  if (!slug) {
    const { state } = currentWeekend(flags);
    slug = state ? state.slug : GLOBAL;
  }
  if (slug === GLOBAL) {
    return globalNewsList(flags);
  }
  const res = convexRun('ops:newsList', { raceSlug: slug }, flags);
  if (flags.json) {
    return console.log(JSON.stringify(res, null, 2));
  }
  if (!res) {
    fail(`no race "${slug}"`);
  }
  const active = res.items.filter((i) => i.active).length;
  console.log(
    `${res.race.slug} · ${res.race.name} · ${active} active, ${res.items.length - active} retracted`,
  );
  for (const item of res.items) {
    console.log(newsRow(item));
  }
}

function newsShow(slug, key, flags) {
  if (!slug || !key) {
    fail('news show <slug|global> <key>');
  }
  if (slug === GLOBAL) {
    const { items } = convexRun('globalNews:listForOperators', {}, flags);
    const story = items.find((i) => i.key === key);
    if (!story) {
      fail(`no global item "${key}"`);
    }
    return console.log(JSON.stringify(story, null, 2));
  }
  const res = convexRun('ops:newsList', { raceSlug: slug, key }, flags);
  if (!res) {
    fail(`no race "${slug}"`);
  }
  if (!res.item) {
    fail(`no item "${key}" on ${slug}`);
  }
  // Ids mean nothing to a reader of one item; --json keeps them.
  const {
    _id,
    _creationTime,
    raceId: _raceId,
    feedReleaseScheduledId: _release,
    ...item
  } = res.item;
  if (flags.json) {
    return console.log(JSON.stringify(res.item, null, 2));
  }
  console.log(JSON.stringify(item, null, 2));
}

const WOULD = {
  created: 'create',
  updated: 'update',
  republished: 'republish',
};

const DATE_FIELDS = ['sourcePublishedAt', 'feedVisibleAt'];
const NEWS_REQUIRED_FIELDS = [
  'raceSlug',
  'key',
  'headline',
  'body',
  'affectsSessions',
  'sourceName',
  'sourceUrl',
];
// A story about no race (`"global": true`) goes to globalNews:publish, whose
// validator takes exactly these fields. Anything else would fail there and be
// reported to Sentry, so it is refused here instead.
const GLOBAL_NEWS_REQUIRED_FIELDS = [
  'key',
  'headline',
  'body',
  'sourceName',
  'sourceUrl',
];
const GLOBAL_NEWS_FIELDS = new Set([
  ...GLOBAL_NEWS_REQUIRED_FIELDS,
  'team',
  'topic',
  'sourcePublishedAt',
]);

function newsShapeProblem(item) {
  // Checked here for both kinds: globalNews:publish would only say `valid:
  // false`, and raceNews:publish throws on the first bad item of an array.
  if (item.topic !== undefined && !NEWS_TOPICS.includes(item.topic)) {
    return `topic "${item.topic}" is not one of ${NEWS_TOPICS.join(', ')}`;
  }
  if (item.global === true) {
    const missing = GLOBAL_NEWS_REQUIRED_FIELDS.filter(
      (f) => item[f] === undefined,
    );
    if (missing.length) {
      return `missing ${missing.join(', ')}`;
    }
    const extra = Object.keys(item).filter(
      (f) =>
        f !== 'global' &&
        f !== 'dryRun' &&
        f !== 'notDuplicateOf' &&
        !GLOBAL_NEWS_FIELDS.has(f),
    );
    if (extra.length) {
      return `a global story does not take ${extra.join(', ')}`;
    }
    return null;
  }
  const missing = NEWS_REQUIRED_FIELDS.filter((f) => item[f] === undefined);
  if (missing.length) {
    return (
      `missing ${missing.join(', ')}` +
      (missing.includes('raceSlug')
        ? ' (a story about no race needs "global": true)'
        : '')
    );
  }
  return null;
}

function toEpoch(value, field, key) {
  if (value === undefined || typeof value === 'number') {
    return value;
  }
  const ms = Date.parse(value);
  if (Number.isNaN(ms)) {
    fail(`${key}: ${field} "${value}" is not a date`);
  }
  return ms;
}

// The stories a batch could repeat: all global news, each race the batch
// files under, and, for a global story, the races either side of today.
function liveStories(items, flags) {
  const stories = [];
  const global = convexRun('globalNews:listForOperators', {}, flags);
  for (const story of global?.items ?? []) {
    stories.push({ ...story, scope: 'global' });
  }
  const slugs = new Set(
    items.filter((item) => item.global !== true).map((item) => item.raceSlug),
  );
  if (items.some((item) => item.global === true)) {
    const now = Date.now();
    const season = new Date(now).getUTCFullYear();
    const races = convexRun('races:listRaces', { season }, flags) ?? [];
    for (const race of races) {
      if (
        race.raceStartAt > now - 10 * DAY &&
        race.raceStartAt < now + 21 * DAY
      ) {
        slugs.add(race.slug);
      }
    }
  }
  for (const raceSlug of slugs) {
    const res = convexRun('raceNews:listForOperators', { raceSlug }, flags);
    for (const story of res?.items ?? []) {
      stories.push({ ...story, scope: raceSlug });
    }
  }
  return stories;
}

// A new key that repeats a live story is refused before the first write; a
// likely repeat from another source is printed for the operator to judge.
// See scripts/news-duplicates.mjs.
function checkDuplicates(items, flags) {
  const incoming = items.map((item) => ({
    scope: item.global === true ? 'global' : item.raceSlug,
    key: item.key,
    headline: item.headline,
    sourceUrl: item.sourceUrl,
    notDuplicateOf: item.notDuplicateOf,
  }));
  const { refusals, warnings } = findDuplicates(
    incoming,
    liveStories(items, flags),
  );
  for (const warning of warnings) {
    console.log(warning);
  }
  if (refusals.length) {
    fail(`refused, nothing was published:\n${refusals.join('\n')}`);
  }
}

function newsPublish(file, flags) {
  if (!file) {
    fail('news publish <file.json>');
  }
  let parsed;
  try {
    parsed = JSON.parse(readFileSync(path.resolve(file), 'utf8'));
  } catch (error) {
    fail(`cannot read ${file}: ${error.message}`);
  }
  const items = Array.isArray(parsed) ? parsed : [parsed];
  // Checked before the first call: Convex reports a validator miss to Sentry,
  // and an array would publish the items ahead of the bad one.
  for (const item of items) {
    const problem = newsShapeProblem(item);
    if (problem) {
      fail(`${item.key ?? 'item'}: ${problem}`);
    }
  }
  // Every local check first: the duplicate check is the first Convex call.
  for (const item of items) {
    for (const field of DATE_FIELDS) {
      if (item[field] !== undefined) {
        toEpoch(item[field], field, item.key);
      }
    }
  }
  checkDuplicates(items, flags);
  const apply = Boolean(flags.apply);
  for (const raw of items) {
    const {
      dryRun: _ignored,
      global: isGlobal,
      notDuplicateOf: _cleared,
      ...item
    } = raw;
    for (const field of DATE_FIELDS) {
      if (item[field] !== undefined) {
        item[field] = toEpoch(item[field], field, item.key);
      }
    }
    if (isGlobal === true) {
      publishGlobalNews(item, apply, flags);
      continue;
    }
    const res = convexRun(
      'raceNews:publish',
      { ...item, ...(apply ? {} : { dryRun: true }) },
      flags,
    );
    if (flags.json) {
      console.log(JSON.stringify(res, null, 2));
      continue;
    }
    const bits = [
      apply ? res.action : `would ${WOULD[res.action] ?? res.action}`,
      `${res.race.slug}/${res.key}`,
      `[${res.affectsSessions.join(',') || 'general'}]`,
    ];
    bits.push(res.topic ?? 'no topic');
    if (res.driverCodes?.length) {
      bits.push(res.driverCodes.join(','));
    }
    bits.push(`source ${res.sourcePublished ?? 'undated'}`);
    if (res.feedVisibleAt) {
      bits.push(`feed held until ${when(res.feedVisibleAt)}`);
    }
    if (res.gridPositions) {
      bits.push(`grid ${res.gridPositions} (${res.gridNewsLinks ?? 0} linked)`);
    }
    console.log(bits.join('  '));
    if (res.missingNewsKeys?.length) {
      console.log(`  MISSING newsKeys: ${JSON.stringify(res.missingNewsKeys)}`);
    }
    if (res.validationProblem) {
      console.log(
        `  VALIDATION: ${res.validationProblem.message ?? JSON.stringify(res.validationProblem)}`,
      );
    }
    warnNoTopic(res.topic);
    if (!res.team && (res.driverCodes ?? []).length === 0) {
      warnNoTeam(item, flags);
    }
  }
  if (!apply) {
    console.log('dry run. Re-run with --apply to publish.');
  }
}

function publishGlobalNews(item, apply, flags) {
  const res = convexRun(
    'globalNews:publish',
    { ...item, ...(apply ? {} : { dryRun: true }) },
    flags,
  );
  if (flags.json) {
    console.log(JSON.stringify(res, null, 2));
    return;
  }
  const bits = [
    apply ? 'published' : `would ${WOULD[res.action] ?? res.action}`,
    `global/${item.key}`,
  ];
  // A real run returns the row's id, so the topic is read from the item.
  const topic = typeof res === 'object' && res ? res.topic : item.topic;
  bits.push(topic ?? 'no topic');
  // A dry run reports the team a real run would store, the stored one
  // included; a real run returns only the id.
  const team = item.team ?? (typeof res === 'object' ? res?.team : undefined);
  if (team) {
    bits.push(team);
  }
  bits.push(
    `source ${
      item.sourcePublishedAt === undefined
        ? 'undated'
        : new Date(item.sourcePublishedAt).toISOString()
    }`,
  );
  console.log(bits.join('  '));
  if (!apply && res.valid === false) {
    console.log('  VALIDATION: globalNews:publish would reject this item');
  }
  warnNoTopic(topic);
  if (!team) {
    warnNoTeam(item, flags);
  }
}

// A story with no team renders grey. Most stories name their team, so say
// which one when the text points at exactly one. See `scripts/news-team.mjs`.
let rosterForTeams;
function warnNoTeam(item, flags) {
  rosterForTeams ??= (convexRun('drivers:listDrivers', {}, flags) ?? []).map(
    (d) => ({
      name: d.familyName ?? d.displayName?.split(' ').pop(),
      team: d.team,
    }),
  );
  const hint = suggestStoryTeam(
    item.headline ?? '',
    item.body ?? '',
    Object.keys(TEAM_COLORS),
    rosterForTeams,
  );
  if (hint) {
    console.log(
      `  NO TEAM: it names ${hint.names.join(', ')}. Add "team": "${hint.team}" for its colours.`,
    );
  }
}

// Every story gets a topic: the news API serves it and filters on it. A
// correction keeps the one it has, so this only fires for a story with none.
function warnNoTopic(topic) {
  if (topic === undefined || topic === null) {
    console.log(`  NO TOPIC: add "topic", one of ${NEWS_TOPICS.join(', ')}`);
  }
}

function newsRetract(slug, key, flags) {
  if (!slug || !key) {
    fail('news retract <slug> <key>');
  }
  if (!flags.apply) {
    const res = convexRun('ops:newsList', { raceSlug: slug, key }, flags);
    if (!res?.item) {
      fail(`no item "${key}" on ${slug}`);
    }
    console.log(
      `would retract ${slug}/${key} (${res.item.active ? 'active' : 'already retracted'})`,
    );
    console.log(`    ${res.item.headline}`);
    console.log('Re-run with --apply to retract. This removes its feed card.');
    return;
  }
  const res = convexRun('raceNews:retract', { raceSlug: slug, key }, flags);
  if (flags.json) {
    return console.log(JSON.stringify(res, null, 2));
  }
  console.log(
    `${res.action} ${slug}/${res.key}${res.headline ? `  ${res.headline}` : ''}`,
  );
}

function newsMove(from, to, keys, flags) {
  if (!from || !to || keys.length === 0) {
    fail('news move <from> <to> <key>...');
  }
  const res = convexRun(
    'raceNews:move',
    {
      fromRaceSlug: from,
      toRaceSlug: to,
      keys,
      ...(flags.apply ? {} : { dryRun: true }),
    },
    flags,
  );
  if (flags.json) {
    return console.log(JSON.stringify(res, null, 2));
  }
  console.log(
    `${res.action === 'dry_run' ? 'would move' : 'moved'} ${res.from} → ${res.to}`,
  );
  for (const item of res.items) {
    console.log(
      `  ${item.active ? '✓' : '✗'} ${item.key}${item.feedEvent ? ' (+feed card)' : ''}  ${item.headline}`,
    );
  }
  if (!flags.apply) {
    console.log('dry run. Re-run with --apply to move.');
  }
}

// ---------------------------------------------------------------------------
// news scan

// F1-only feeds that answered with dated items in September 2026. formula1.com
// carries no dates, so its items always pass the window; the URL check still
// drops the ones already filed. planetf1 404s and the FIA feed has no titles.
const NEWS_FEEDS = [
  ['Formula 1', 'https://www.formula1.com/en/latest/all.xml'],
  ['Autosport', 'https://www.autosport.com/rss/f1/news/'],
  ['Motorsport.com', 'https://www.motorsport.com/rss/f1/news/'],
  ['RaceFans', 'https://www.racefans.net/feed/'],
  ['The Race', 'https://www.the-race.com/rss/'],
  ['BBC Sport', 'https://feeds.bbci.co.uk/sport/formula1/rss.xml'],
  ['Sky Sports', 'https://www.skysports.com/rss/12433'],
  ['Crash', 'https://www.crash.net/rss/f1'],
];

// Stories that never become a news item: listings, media, betting, features.
const NEWS_NOISE =
  /\b(quiz|live|video|watch|podcast|betting|odds|tips|gallery|pictures|ratings|rated|ranked|power rankings|what time|how to|preview show|q&a|opinion|column|verdict|on this day|f1 fantasy|tv schedule)\b/i;

// Words that make a story more likely to change a pick or the grid.
const NEWS_SIGNALS =
  /\b(penalt\w*|grid|power unit|engine|gearbox|reprimand|stewards?|disqualif\w*|ruled out|replace\w*|reserve|withdraw\w*|injur\w*|illness|ill|fitness|stand-in|substitut\w*|confirmed|signs?|contract|weather|rain|storm|heat|upgrade\w*|protest|appeal|fia|summons|investigat\w*|banned|cancel\w*)\b/i;

const STOPWORDS = new Set(
  'the a an and or of to in on at for with from by is are was be as after before over into his her their its it this that f1 formula grand prix gp new says say said will could would has have had not but more than why how what who when'.split(
    ' ',
  ),
);

function feedField(xml, tag) {
  const m = xml.match(new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)</${tag}>`, 'i'));
  if (!m) {
    return '';
  }
  return textOf(m[1].replace(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/, '$1'));
}

async function fetchFeed([source, url]) {
  try {
    const response = await fetch(url, {
      headers: { 'user-agent': 'Mozilla/5.0 gpp-cli' },
      signal: AbortSignal.timeout(12_000),
    });
    if (!response.ok) {
      return { source, error: `HTTP ${response.status}`, items: [] };
    }
    const xml = await response.text();
    const items = [];
    for (const [block] of xml.matchAll(/<(item|entry)\b[\s\S]*?<\/\1>/gi)) {
      const link =
        feedField(block, 'link') ||
        decode(block.match(/<link[^>]+href="([^"]+)"/i)?.[1] ?? '');
      // Sky dates its items in BST, which Date.parse does not know.
      const date = Date.parse(
        (
          feedField(block, 'pubDate') ||
          feedField(block, 'published') ||
          feedField(block, 'updated') ||
          feedField(block, 'dc:date')
        ).replace(/\bBST$/, '+0100'),
      );
      const title = feedField(block, 'title');
      if (title && link) {
        items.push({
          source,
          title,
          url: link.trim(),
          date: Number.isFinite(date) ? date : null,
        });
      }
    }
    return { source, items };
  } catch (error) {
    return {
      source,
      error: error.name === 'TimeoutError' ? 'timeout' : error.message,
      items: [],
    };
  }
}

// Strip tracking params and trailing slashes, so the same article matches
// the sourceUrl it was filed under.
function normalizeUrl(url) {
  try {
    const u = new URL(url);
    return `${u.hostname.replace(/^www\./, '')}${u.pathname.replace(/\/+$/, '')}`;
  } catch {
    return url;
  }
}

function titleTokens(title) {
  return new Set(
    title
      .toLowerCase()
      .replace(/[’']s\b/g, '')
      .split(/[^\p{L}\p{N}]+/u)
      .filter((w) => w.length > 2 && !STOPWORDS.has(w)),
  );
}

function overlap(a, b) {
  let shared = 0;
  for (const w of a) {
    if (b.has(w)) {
      shared++;
    }
  }
  return { shared, jaccard: shared / (a.size + b.size - shared || 1) };
}

// Plain `node` only strips types from .ts files on 22.18+ / 23.6+, so load
// TypeScript through tsx's API rather than a bare import(). Imported lazily
// so the commands that don't need it keep working without it.
async function importTs(file) {
  let tsImport;
  try {
    ({ tsImport } = await import('tsx/esm/api'));
  } catch (error) {
    if (error?.code === 'ERR_MODULE_NOT_FOUND') {
      fail('tsx is not installed. Run pnpm install first.');
    }
    throw error;
  }
  return tsImport(pathToFileURL(file).href, import.meta.url);
}

async function newsScan(slug, flags) {
  let offSeason = null;
  if (!slug) {
    const weekend = currentWeekend(flags);
    offSeason = weekend.offSeason;
    // Off-season, the scan reads around the race ahead and the one behind.
    // Before the next season is seeded there is only the one behind.
    slug = (weekend.state ?? offSeason.nextRace ?? offSeason.lastRace).slug;
  }
  const season = Number(slug.match(/-(\d{4})$/)?.[1]);
  const [feeds, existing, global, roster, calendar, circuitModule] =
    await Promise.all([
      Promise.all(NEWS_FEEDS.map(fetchFeed)),
      Promise.resolve(
        convexRun('raceNews:listForOperators', { raceSlug: slug }, flags),
      ),
      Promise.resolve(convexRun('globalNews:listForOperators', {}, flags)),
      Promise.resolve(convexRun('drivers:listDrivers', {}, flags)),
      Promise.resolve(
        season && !offSeason
          ? convexRun('races:listRaces', { season }, flags)
          : [],
      ),
      importTs(path.join(repoRoot, 'packages/shared/src/circuits.ts')),
    ]);
  const race = existing?.race;
  if (!race) {
    fail(`no race "${slug}"`);
  }
  // The round before. Early in race week most of the feeds are its
  // aftermath, which belongs under its own slug, not this one.
  const previous = offSeason
    ? offSeason.nextRace && offSeason.lastRace
    : (calendar ?? [])
        .filter((r) => r.round < race.round)
        .sort((a, b) => b.round - a.round)[0];
  const previousNews = previous
    ? convexRun('raceNews:listForOperators', { raceSlug: previous.slug }, flags)
    : null;
  const filed = [
    ...(existing.items ?? []),
    ...(previousNews?.items ?? []),
    ...(global?.items ?? []),
  ];
  const filedUrls = new Set(filed.map((i) => normalizeUrl(i.sourceUrl)));
  const filedTokens = filed
    .filter((i) => i.active)
    .map((i) => ({
      key: i.key,
      tokens: titleTokens(i.headline),
      textTokens: titleTokens(`${i.headline} ${i.body ?? ''}`),
      codes: i.driverCodes ?? i.drivers?.map((d) => d.code) ?? [],
      at: i.sourcePublishedAt ?? i.publishedAt,
    }));

  // Names that tie a story to a weekend.
  function placesFor(r) {
    const circuit = circuitModule.getCircuitForRace(r.slug);
    return [
      r.name.replace(/ Grand Prix$/, ''),
      circuit?.name.replace(
        / (International )?(Circuit|Autodrome|Street Circuit)$/,
        '',
      ),
      circuit?.locality,
      circuit?.country,
    ].filter((p, i, all) => p && all.indexOf(p) === i);
  }
  function mentions(terms, text) {
    return terms.some((p) => new RegExp(`\\b${p}\\b`, 'i').test(text));
  }
  const places = placesFor(race);
  const previousPlaces = previous ? placesFor(previous) : [];
  const drivers = (roster ?? []).map((d) => ({
    code: d.code,
    name: d.familyName ?? d.displayName.split(' ').pop(),
  }));
  const teams = [...new Set((roster ?? []).map((d) => d.team).filter(Boolean))];

  // Default window: from the newest item already filed for this race (minus
  // a day, for stories found late), at most a week back.
  const newest = Math.max(
    0,
    ...(existing.items ?? []).map((i) => i.sourcePublishedAt ?? i.publishedAt),
  );
  const since = flags.days
    ? Date.now() - Number(flags.days) * DAY
    : offSeason
      ? Date.now() - 7 * DAY
      : Math.max(newest - DAY, Date.now() - 7 * DAY);

  const counts = { seen: 0, old: 0, filed: 0, noise: 0, covered: 0 };
  const fresh = [];
  for (const feed of feeds) {
    for (const item of feed.items) {
      counts.seen++;
      if (item.date !== null && item.date < since) {
        counts.old++;
      } else if (filedUrls.has(normalizeUrl(item.url))) {
        counts.filed++;
      } else if (
        (NEWS_NOISE.test(item.title) || /\/(video|watch)\//.test(item.url)) &&
        !flags.all
      ) {
        counts.noise++;
      } else {
        fresh.push({ ...item, tokens: titleTokens(item.title) });
      }
    }
  }

  // Cluster the same story across outlets; the earliest item leads.
  fresh.sort((a, b) => (a.date ?? Infinity) - (b.date ?? Infinity));
  const clusters = [];
  for (const item of fresh) {
    // Match against each member, not the cluster's pooled words: a pool grows
    // with every story it takes in and ends up swallowing unrelated ones.
    const home = clusters.find((c) =>
      c.items.some((member) => {
        const o = overlap(member.tokens, item.tokens);
        return o.jaccard >= 0.4 || o.shared >= 4;
      }),
    );
    if (home) {
      home.items.push(item);
      for (const w of item.tokens) {
        home.tokens.add(w);
      }
    } else {
      clusters.push({ items: [item], tokens: new Set(item.tokens) });
    }
  }

  const rows = [];
  for (const cluster of clusters) {
    const lead = cluster.items[0];
    const text = cluster.items.map((i) => i.title).join(' ');
    const codes = drivers
      .filter((d) => new RegExp(`\\b${d.name}\\b`, 'i').test(text))
      .map((d) => d.code);
    // Filed headlines name the venue ("Sepang") where outlets name the race
    // ("Bahrain GP"), so a story about the same drivers also matches on the
    // filed body. Each headline is matched on its own, as in clustering: five
    // outlets' pooled words overlap almost any item about the same driver.
    const covered = filedTokens.find((f) =>
      cluster.items.some((member) => {
        const o = overlap(f.tokens, member.tokens);
        if (o.shared >= 3 && o.jaccard >= 0.2) {
          return true;
        }
        const body = overlap(f.textTokens, member.tokens).shared;
        if (
          f.codes.length > 0 &&
          f.codes.every((c) => codes.includes(c)) &&
          body >= 3
        ) {
          return true;
        }
        // Team and paddock stories carry no driver codes.
        return o.shared >= 2 && body >= 4;
      }),
    );
    // A story that first broke well after the filed item is a development
    // of it (a possible penalty confirmed, a ride finished), which is a
    // republish under that key. Hiding it is how both of those went unseen.
    const followUp =
      covered && lead.date !== null && lead.date > covered.at + FOLLOW_UP_AFTER;
    if (covered && !followUp && !flags.all) {
      counts.covered++;
      continue;
    }
    const place = mentions(places, text);
    const lastRound = !place && mentions(previousPlaces, text);
    const team = teams.some((t) =>
      new RegExp(`\\b${t.split(' ')[0]}\\b`, 'i').test(text),
    );
    const signal = NEWS_SIGNALS.test(text);
    const score =
      (place ? 3 : 0) +
      (signal ? 2 : 0) +
      Math.min(codes.length, 2) +
      (team ? 1 : 0) +
      (cluster.items.length > 1 ? 1 : 0);
    rows.push({
      cluster,
      lead,
      codes,
      place,
      lastRound,
      signal,
      covered,
      followUp,
      score,
    });
  }
  rows.sort(
    (a, b) => b.score - a.score || (b.lead.date ?? 0) - (a.lead.date ?? 0),
  );
  const weekendRows = rows.filter((r) => !r.lastRound);
  const lastRoundRows = rows.filter((r) => r.lastRound);

  if (flags.json) {
    return console.log(
      JSON.stringify(
        rows.map((r) => ({
          section: r.lastRound ? previous.slug : offSeason ? GLOBAL : race.slug,
          score: r.score,
          codes: r.codes,
          covered: r.covered?.key ?? null,
          followUp: Boolean(r.followUp),
          items: r.cluster.items.map((i) => ({
            source: i.source,
            title: i.title,
            url: i.url,
            date: i.date,
          })),
        })),
        null,
        2,
      ),
    );
  }
  const errors = feeds
    .filter((f) => f.error)
    .map((f) => `${f.source} ${f.error}`);
  console.log(
    `${offSeason ? 'off-season' : race.slug} · since ${when(since)} · ${counts.seen} items from ${feeds.length - errors.length}/${feeds.length} feeds` +
      ` · dropped ${counts.old} older, ${counts.filed} already sourced, ${counts.noise} listings/media, ${counts.covered} look covered`,
  );
  if (errors.length) {
    console.log(`feeds failed: ${errors.join(', ')}`);
  }
  console.log(
    `weekend terms: ${places.join(', ')}` +
      (previous ? ` · last round: ${previousPlaces.join(', ')}` : ''),
  );
  if (offSeason) {
    console.log(
      `file as "global": true, unless the story is about ${[race, previous]
        .filter(Boolean)
        .map((r) => r.slug)
        .join(' or ')} itself`,
    );
  }
  function printRow(r) {
    const tags = [
      r.place ? 'weekend' : null,
      r.signal ? 'signal' : null,
      r.codes.length ? r.codes.join(',') : null,
      r.covered
        ? r.followUp
          ? `newer than ${r.covered.key}`
          : `≈${r.covered.key}`
        : null,
    ].filter(Boolean);
    const others = r.cluster.items.slice(1).map((i) => i.source);
    const outlets = [r.lead.source, ...new Set(others)].join('+');
    console.log(
      `${r.score} ${r.lead.date ? day(r.lead.date) : '--'} ${outlets}  ${r.lead.title}${tags.length ? `  [${tags.join(' ')}]` : ''}\n    ${r.lead.url.replace(/\?utm_[^#]*$/, '')}`,
    );
  }
  function printSection(list, limit) {
    for (const r of list.slice(0, limit)) {
      printRow(r);
    }
    if (list.length > limit) {
      console.log(
        `… ${list.length - limit} lower-scored (--all shows them, noise and covered too)`,
      );
    }
  }
  printSection(weekendRows, flags.all ? Infinity : 20);
  if (lastRoundRows.length) {
    console.log(
      `\nlast round · ${previous.slug} (about that race only; file there if new)`,
    );
    printSection(lastRoundRows, flags.all ? Infinity : 8);
  }
}

// ---------------------------------------------------------------------------
// page

const ENTITIES = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  '#39': "'",
};

function decode(text) {
  return text.replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, name) => {
    if (name[0] === '#') {
      const code =
        name[1] === 'x' || name[1] === 'X'
          ? parseInt(name.slice(2), 16)
          : Number(name.slice(1));
      return Number.isFinite(code) ? String.fromCodePoint(code) : m;
    }
    return ENTITIES[name.toLowerCase()] ?? m;
  });
}

function textOf(html) {
  return decode(html.replace(/<[^>]+>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
}

async function pageCommand(target, flags) {
  if (!target) {
    fail('page <url|/path>');
  }
  const url = /^https?:\/\//.test(target)
    ? target
    : `${flags.prod ? 'https://grandprixpicks.com' : 'http://localhost:3000'}${target.startsWith('/') ? '' : '/'}${target}`;
  let response;
  try {
    response = await fetch(url, {
      redirect: 'manual',
      // Motorsport.com and Autosport answer a non-browser agent with a 403.
      // A /path (our own site) keeps the plain one, out of our analytics.
      headers: {
        'user-agent': /^https?:\/\//.test(target) ? BROWSER_AGENT : 'gpp-cli',
        'accept-language': 'en',
      },
    });
  } catch (error) {
    fail(
      `${url}: ${error.cause?.code ?? error.message}${url.includes('localhost') ? ' (is `pnpm dev` running?)' : ''}`,
    );
  }
  const location = response.headers.get('location');
  console.log(`${response.status} ${url}${location ? ` → ${location}` : ''}`);
  if (location) {
    return;
  }
  const html = await response.text();

  function attr(re) {
    return decode(html.match(re)?.[1] ?? '');
  }
  const head = {
    title: textOf(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? ''),
    description: attr(/<meta[^>]+name="description"[^>]+content="([^"]*)"/i),
    canonical: attr(/<link[^>]+rel="canonical"[^>]+href="([^"]*)"/i),
    robots: attr(/<meta[^>]+name="robots"[^>]+content="([^"]*)"/i),
    // The source date a news item needs, so it is not a second fetch.
    published:
      attr(
        /<meta[^>]+property="article:published_time"[^>]+content="([^"]*)"/i,
      ) || attr(/"datePublished":\s*"([^"]*)"/),
  };
  for (const [k, value] of Object.entries(head)) {
    if (value) {
      console.log(`${k}: ${value}`);
    }
  }
  // Embedded X posts: a team's or the FIA's own post on the story, which an
  // X selection can quote instead of attaching our card (docs/news-social.md).
  const xPosts = [
    ...new Set(
      [
        ...html.matchAll(
          /https?:\/\/(?:x|twitter)\.com\/([A-Za-z0-9_]+)\/status\/(\d+)/g,
        ),
      ]
        .filter((m) => !/^(i|intent|share|home|search)$/i.test(m[1]))
        .map((m) => `https://x.com/${m[1]}/status/${m[2]}`),
    ),
  ];
  if (xPosts.length) {
    console.log(`x posts: ${xPosts.join(' ')}`);
  }

  const main =
    html.match(/<main[\s\S]*<\/main>/i)?.[0] ??
    html.match(/<body[\s\S]*<\/body>/i)?.[0] ??
    html;
  const cleaned = main
    .replace(/<(script|style|svg|noscript|template)\b[\s\S]*?<\/\1>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '');
  const lines = [];
  const blockRe =
    /<(h[1-6]|p|li|td|th|dt|dd|figcaption|blockquote|button|a|label|summary)\b[^>]*>([\s\S]*?)<\/\1>/gi;
  // Headings and block text in document order, one line each.
  for (const m of cleaned.matchAll(blockRe)) {
    const text = textOf(m[2]);
    if (!text) {
      continue;
    }
    const tag = m[1].toLowerCase();
    const prefix = /^h[1-6]$/.test(tag)
      ? `${'#'.repeat(Number(tag[1]))} `
      : tag === 'li'
        ? '- '
        : tag === 'a' || tag === 'button'
          ? `[${tag}] `
          : '';
    const line = prefix + text;
    if (lines[lines.length - 1] !== line) {
      lines.push(line);
    }
  }
  let output = lines;
  if (typeof flags.grep === 'string') {
    const re = new RegExp(flags.grep, 'i');
    output = lines.filter((line) => re.test(line));
  }
  const body = output.join('\n');
  const limit = flags.full ? Infinity : 4000;
  console.log(
    body.length > limit
      ? `${body.slice(0, limit)}\n… ${body.length - limit} more chars (--full, or --grep)`
      : body,
  );
}

// ---------------------------------------------------------------------------
// schema

function schemaTables() {
  const lines = readFileSync(
    path.join(backendDir, 'convex/schema.ts'),
    'utf8',
  ).split('\n');
  const starts = [];
  lines.forEach((line, i) => {
    const m = line.match(/^ {2}(\w+): defineTable\(/);
    if (m) {
      starts.push({ name: m[1], index: i });
    }
  });
  return starts.map(({ name, index }, n) => {
    const next = n + 1 < starts.length ? starts[n + 1].index : lines.length - 1;
    let end = next;
    // Comments and blanks just above the next table belong to it.
    while (end > index && /^\s*(\/\/|\/\*|\*|$)/.test(lines[end - 1])) {
      end--;
    }
    let begin = index;
    while (begin > 0 && /^\s*(\/\/|\/\*|\*)/.test(lines[begin - 1])) {
      begin--;
    }
    return {
      name,
      doc: lines.slice(begin, index),
      body: lines.slice(index, end),
    };
  });
}

function schemaCommand(names, flags) {
  const tables = schemaTables();
  if (names.length === 0) {
    for (const table of tables) {
      const indexes = table.body
        .join('\n')
        .matchAll(/\.(?:index|searchIndex|vectorIndex)\(\s*'(\w+)'/g);
      console.log(
        `${table.name}: ${[...indexes].map((m) => m[1]).join(', ') || '-'}`,
      );
    }
    return;
  }
  for (const name of names) {
    const table = tables.find(
      (t) => t.name.toLowerCase() === name.toLowerCase(),
    );
    if (!table) {
      fail(`no table "${name}". Run \`gpp schema\` for the list.`);
    }
    const body = flags.full
      ? [...table.doc, ...table.body]
      : table.body.filter((line) => !/^\s*(\/\/|\/\*\*?|\*)/.test(line));
    console.log(body.join('\n'));
  }
}

// ---------------------------------------------------------------------------
// usage

function resultLength(content) {
  if (typeof content === 'string') {
    return content.length;
  }
  if (!Array.isArray(content)) {
    return 0;
  }
  return content.reduce(
    (n, b) => n + (b?.type === 'text' ? (b.text?.length ?? 0) : 0),
    0,
  );
}

function usageKey(name, input) {
  if (name !== 'Bash') {
    if (name === 'Read') {
      return 'Read';
    }
    if (name === 'WebFetch') {
      return `WebFetch ${input.url?.match(/https?:\/\/([^/]+)/)?.[1] ?? '?'}`;
    }
    return name;
  }
  const cmd = (input.command ?? '').trim().replace(/^cd [^&;]+(&&|;)\s*/, '');
  const convex = cmd.match(/convex (run|data)((?:\s+--\S+)*)\s+([\w:/.]+)/);
  if (convex) {
    return `convex ${convex[1]} ${convex[3]}${cmd.includes('--prod') ? ' --prod' : ''}`;
  }
  const gpp = cmd.match(
    /gpp(?:\.mjs)?\s+(\w+(?:\s+(?:list|show|scan|publish|retract|move))?)/,
  );
  if (gpp) {
    return `gpp ${gpp[1]}`;
  }
  const pnpm = cmd.match(/^pnpm (?:--filter \S+ |-F \S+ )?(?:run )?([\w:.-]+)/);
  if (pnpm) {
    return `pnpm ${pnpm[1]}`;
  }
  const git = cmd.match(/^git (\w+)/);
  if (git) {
    return `git ${git[1]}`;
  }
  return cmd.split(/\s+/)[0]?.slice(0, 30) || '?';
}

function usageCommand(flags) {
  const days = Number(flags.days ?? 30);
  const dir = path.join(
    homedir(),
    '.claude/projects',
    repoRoot.replace(/[/.]/g, '-'),
  );
  let files;
  try {
    files = readdirSync(dir).filter((f) => f.endsWith('.jsonl'));
  } catch {
    fail(`no transcripts at ${dir}`);
  }
  const since = Date.now() - days * DAY;
  const calls = new Map();
  const sizes = new Map();
  const turns = new Map();
  let sessions = 0;
  let screenshots = 0;
  for (const file of files) {
    const full = path.join(dir, file);
    if (statSync(full).mtimeMs < since) {
      continue;
    }
    if (
      typeof flags.session === 'string' &&
      !flags.session.split(',').some((prefix) => file.startsWith(prefix))
    ) {
      continue;
    }
    const text = readFileSync(full, 'utf8');
    if (
      typeof flags.skill === 'string' &&
      !text.includes(`"skill":"${flags.skill}"`)
    ) {
      continue;
    }
    sessions++;
    for (const line of text.split('\n')) {
      if (!line.includes('tool_') && !line.includes('"usage"')) {
        continue;
      }
      let entry;
      try {
        entry = JSON.parse(line);
      } catch {
        continue;
      }
      // One API response can span several transcript lines; count it once.
      const usage = entry.message?.usage;
      if (usage && entry.message.id) {
        turns.set(entry.message.id, usage);
      }
      const content = entry.message?.content;
      if (!Array.isArray(content)) {
        continue;
      }
      for (const block of content) {
        if (block?.type === 'tool_use') {
          calls.set(block.id, {
            key: usageKey(block.name, block.input ?? {}),
            session: file,
          });
          if (
            /screenshot/.test(block.name) ||
            block.input?.action === 'screenshot'
          ) {
            screenshots++;
          }
        } else if (block?.type === 'tool_result') {
          sizes.set(block.tool_use_id, resultLength(block.content));
        }
      }
    }
  }
  const agg = new Map();
  let total = 0;
  for (const [id, { key, session }] of calls) {
    const size = sizes.get(id) ?? 0;
    total += size;
    const a = agg.get(key) ?? { calls: 0, chars: 0, sessions: new Set() };
    a.calls++;
    a.chars += size;
    a.sessions.add(session);
    agg.set(key, a);
  }
  const rows = [...agg.entries()].sort((a, b) => b[1].chars - a[1].chars);
  if (flags.json) {
    return console.log(
      JSON.stringify(
        rows.map(([key, a]) => ({
          key,
          calls: a.calls,
          sessions: a.sessions.size,
          chars: a.chars,
        })),
        null,
        2,
      ),
    );
  }
  console.log(
    `${sessions} sessions, last ${days}d · ${calls.size} tool calls · ${total.toLocaleString()} chars of output (~${Math.round(total / 4).toLocaleString()} tokens) · ${screenshots} screenshots (not counted)`,
  );
  const model = { read: 0, write: 0, input: 0, output: 0 };
  for (const u of turns.values()) {
    model.read += u.cache_read_input_tokens ?? 0;
    model.write += u.cache_creation_input_tokens ?? 0;
    model.input += u.input_tokens ?? 0;
    model.output += u.output_tokens ?? 0;
  }
  function perSession(n) {
    return sessions ? Math.round(n / sessions).toLocaleString() : '0';
  }
  // Cache reads dominate the bill: every turn re-reads the whole context, so
  // what a tool returns is paid again on each later turn.
  console.log(
    `per session: ${perSession(turns.size)} turns · ${perSession(model.read)} cache-read · ${perSession(model.write)} cache-write · ${perSession(model.input)} input · ${perSession(model.output)} output tokens`,
  );
  console.log(`${pad('call', 52)}${pad('calls', 7)}${pad('sess', 6)}chars`);
  for (const [key, a] of rows.slice(0, 30)) {
    console.log(
      `${pad(key.slice(0, 50), 52)}${pad(a.calls, 7)}${pad(a.sessions.size, 6)}${a.chars.toLocaleString()}`,
    );
  }
}

// ---------------------------------------------------------------------------
// X posting (news-social.mjs)

function printSocial(result, flags) {
  if (flags.json) {
    return console.log(JSON.stringify(result, null, 2));
  }
  for (const report of result.reports) {
    if (report.action === 'queue') {
      console.log(
        `queue  ${report.posted}/${report.cap} posts on ${report.day} for channel ${report.channelId}`,
      );
      continue;
    }
    console.log(
      `${report.action}  ${report.keys?.join(', ') ?? report.bufferPostId}  ${report.dueAt ?? report.reason ?? ''}`,
    );
    if (report.text) {
      console.log(`  ${report.text.replaceAll('\n', '\n  ')}`);
    }
    if (report.link) {
      console.log(`  reply: ${report.link}`);
    }
    if (report.quote) {
      console.log(`  quotes: ${report.quote}`);
    }
    if (report.imageUrl) {
      console.log(`  image: ${report.imageUrl}`);
    }
    if (report.dailyCapException) {
      console.log(`  daily cap exception: ${report.dailyCapException}`);
    }
  }
  console.log(
    flags.apply
      ? 'X queue checked.'
      : 'dry run. Re-run with --apply to schedule or cancel.',
  );
}

// ---------------------------------------------------------------------------

const { positional, flags } = parseArgs(process.argv.slice(2));
const [command, sub, ...rest] = positional;

switch (command) {
  case 'race':
    raceCommand(sub, flags);
    break;
  case 'news':
    if (sub === 'list') {
      newsList(rest[0], flags);
    } else if (sub === 'show') {
      newsShow(rest[0], rest[1], flags);
    } else if (sub === 'publish') {
      newsPublish(rest[0], flags);
    } else if (sub === 'retract') {
      newsRetract(rest[0], rest[1], flags);
    } else if (sub === 'move') {
      newsMove(rest[0], rest[1], rest.slice(2), flags);
    } else if (sub === 'scan') {
      await newsScan(rest[0], flags);
    } else if (sub === 'social') {
      try {
        const { newsSocial } = await import('./news-social.mjs');
        const result = await newsSocial(rest[0], flags, {
          root: repoRoot,
          convexRun,
          // Buffer's GrandPrixPicks X channel (docs/news-social.md).
          defaultChannel: {
            organizationId: '64f9a17b902afdecc48c8d02',
            channelId: '6a6f4b8a99afb44349e9c0f4',
          },
        });
        printSocial(result, flags);
      } catch (error) {
        fail(error.message);
      }
    } else {
      fail('news list|show|scan|publish|retract|move|social');
    }
    break;
  case 'social':
    if (sub === 'stats') {
      try {
        const { formatStats, socialStats } = await import('./social-stats.mjs');
        const stats = await socialStats({
          organizationId: '64f9a17b902afdecc48c8d02',
          channelId: '6a6f4b8a99afb44349e9c0f4',
          days: flags.days ? Number(flags.days) : 30,
        });
        console.log(
          flags.json ? JSON.stringify(stats, null, 2) : formatStats(stats),
        );
      } catch (error) {
        fail(error.message);
      }
    } else {
      fail('social stats [--days N]');
    }
    break;
  case 'page':
    await pageCommand(sub, flags);
    break;
  case 'run':
    await runCommand(sub, rest[0], flags);
    break;
  case 'schema':
    schemaCommand(positional.slice(1), flags);
    break;
  case 'usage':
    usageCommand(flags);
    break;
  case undefined:
  case 'help':
    console.log(HELP);
    break;
  default:
    fail(`unknown command "${command}"\n\n${HELP}`);
}
