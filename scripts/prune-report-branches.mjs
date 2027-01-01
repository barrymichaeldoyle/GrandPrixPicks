#!/usr/bin/env node

/**
 * Delete the news automation's old report branches from GitHub.
 *
 * Every run leaves its payloads and report on a new `claude/` branch (see
 * `artifacts/automations/news-check/instructions.md`), twice a day, and nothing
 * reads them afterwards. 183 had piled up by 2027-01-01. Run weekly by
 * `.github/workflows/prune-report-branches.yml`.
 *
 * Branches are judged by what is on them, because the names vary: only one that
 * touches nothing outside `artifacts/` counts as a report, so a branch holding
 * code is never deleted however old it is.
 *
 *   node scripts/prune-report-branches.mjs           list what would go
 *   node scripts/prune-report-branches.mjs --apply   delete it
 */

import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import process from 'node:process';
import { pathToFileURL } from 'node:url';

const KEEP_DAYS = 14;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Why a branch stays, or null when it can be deleted. */
export function reasonToKeep({
  branch,
  committedAt,
  listFiles,
  hasOpenPr,
  stateBranch,
  now,
}) {
  if (!branch.startsWith('claude/')) {
    return 'not an automation branch';
  }
  // The live posting journal and its `-lock`: losing either stops X posts.
  if (branch.startsWith(stateBranch)) {
    return 'live news state';
  }
  if (hasOpenPr) {
    return 'open pull request';
  }
  if (now - committedAt < KEEP_DAYS * DAY_MS) {
    return `newer than ${KEEP_DAYS} days`;
  }
  // Asked last: the state branches share no history with main to compare.
  const files = listFiles();
  if (files.length === 0) {
    return 'no report on it';
  }
  if (files.some((file) => !file.startsWith('artifacts/'))) {
    return 'changes files outside artifacts/';
  }
  return null;
}

function run(command, args) {
  return execFileSync(command, args, { encoding: 'utf8' }).trim();
}

function lines(text) {
  return text === '' ? [] : text.split('\n');
}

function main() {
  const apply = process.argv.includes('--apply');
  const { branch: stateBranch } = JSON.parse(
    readFileSync(
      new URL(
        '../artifacts/automations/news-check/state.json',
        import.meta.url,
      ),
      'utf8',
    ),
  );
  if (!stateBranch) {
    throw new Error('state.json names no state branch; refusing to guess.');
  }

  run('git', ['fetch', '--quiet', '--prune', 'origin']);
  const openPrBranches = new Set(
    lines(
      run('gh', [
        ...['pr', 'list', '--state', 'open', '--limit', '1000'],
        ...['--json', 'headRefName', '--jq', '.[].headRefName'],
      ]),
    ),
  );

  const stale = [];
  const refs = run('git', [
    'for-each-ref',
    '--format=%(refname:lstrip=3) %(objectname) %(committerdate:unix)',
    'refs/remotes/origin/claude/',
  ]);
  for (const line of lines(refs)) {
    const [branch, sha, committed] = line.split(' ');
    const reason = reasonToKeep({
      branch,
      committedAt: Number(committed) * 1000,
      listFiles: () =>
        lines(run('git', ['diff', '--name-only', `origin/main...${sha}`])),
      hasOpenPr: openPrBranches.has(branch),
      stateBranch,
      now: Date.now(),
    });
    console.log(`${reason ? 'keep  ' : 'delete'} ${branch} ${reason ?? sha}`);
    if (!reason) {
      stale.push({ branch, sha });
    }
  }

  if (!apply || stale.length === 0) {
    console.log(`${stale.length} to delete${apply ? '' : ' (dry run)'}`);
    return;
  }
  // The lease refuses a branch that moved after it was judged.
  run('git', [
    'push',
    'origin',
    ...stale.map(
      ({ branch, sha }) => `--force-with-lease=refs/heads/${branch}:${sha}`,
    ),
    ...stale.map(({ branch }) => `:refs/heads/${branch}`),
  ]);
  console.log(`${stale.length} deleted`);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
