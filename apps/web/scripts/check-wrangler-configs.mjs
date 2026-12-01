#!/usr/bin/env node
/**
 * The two Wrangler configs must agree on everything except where the build
 * output is.
 *
 * A push to main is built by Cloudflare Pages from the repo root, which reads
 * `/wrangler.toml`. `apps/web/wrangler.toml` is read only by the manual
 * `pnpm deploy`. Smart Placement was added to the second one in October 2026
 * and never reached production: for five weeks the worker ran beside the
 * visitor, and a query Convex answered in 50 ms took 970 ms to come back to
 * Johannesburg. Nothing failed, so nothing said so.
 *
 * Compares the settings, not the text: comments and key order are free.
 */
import { readFileSync } from 'node:fs';

const FILES = ['../../wrangler.toml', 'wrangler.toml'];
/** Differs on purpose: each file names the output from its own directory. */
const PER_FILE_KEYS = new Set(['pages_build_output_dir']);

/** Enough TOML for these files: `[table]` headers and `key = value` lines. */
function settings(path) {
  const found = new Map();
  let table = '';
  for (const raw of readFileSync(path, 'utf8').split('\n')) {
    const line = raw.replace(/#.*$/, '').trim();
    if (!line) {
      continue;
    }
    const header = line.match(/^\[(.+)\]$/);
    if (header) {
      table = `${header[1].trim()}.`;
      continue;
    }
    const separator = line.indexOf('=');
    if (separator === -1) {
      console.error(`${path}: cannot read "${line}"`);
      process.exit(1);
    }
    const key = table + line.slice(0, separator).trim();
    if (!PER_FILE_KEYS.has(key)) {
      found.set(key, line.slice(separator + 1).replace(/\s+/g, ''));
    }
  }
  return found;
}

const [root, web] = FILES.map(settings);
const problems = [];
for (const key of new Set([...root.keys(), ...web.keys()])) {
  if (root.get(key) !== web.get(key)) {
    problems.push(
      `  ${key}: /wrangler.toml has ${root.get(key) ?? 'nothing'}, apps/web/wrangler.toml has ${web.get(key) ?? 'nothing'}`,
    );
  }
}

if (problems.length > 0) {
  console.error(
    'The two Wrangler configs disagree. Pages reads /wrangler.toml; only `pnpm deploy` reads apps/web/wrangler.toml.',
  );
  console.error(problems.join('\n'));
  process.exit(1);
}
console.log('Both Wrangler configs carry the same settings.');
