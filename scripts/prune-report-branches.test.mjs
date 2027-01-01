import assert from 'node:assert/strict';
import { test } from 'node:test';

import { reasonToKeep } from './prune-report-branches.mjs';

const DAY = 24 * 60 * 60 * 1000;
const now = Date.UTC(2027, 0, 31);
const report = {
  branch: 'claude/news-sweep-2027-01-01-morning',
  committedAt: now - 30 * DAY,
  listFiles: () => ['artifacts/news/2027-01-01-sweep.md'],
  hasOpenPr: false,
  stateBranch: 'claude/news-social-state',
  now,
};

test('an old report goes, whatever the run called its branch', () => {
  assert.equal(reasonToKeep(report), null);
  assert.equal(
    reasonToKeep({ ...report, branch: 'claude/eloquent-bell-5psrjl' }),
    null,
  );
});

test('the live posting journal and its lock stay, however old', () => {
  for (const branch of [
    'claude/news-social-state',
    'claude/news-social-state-lock',
  ]) {
    assert.equal(
      reasonToKeep({
        ...report,
        branch,
        listFiles: () => assert.fail('no merge base with main'),
      }),
      'live news state',
    );
  }
});

test('anything that is not a finished report stays', () => {
  for (const change of [
    { branch: 'main' },
    { branch: 'codex/old-work' },
    { hasOpenPr: true },
    { committedAt: now - 13 * DAY },
    { listFiles: () => [] },
    { listFiles: () => [...report.listFiles(), 'scripts/gpp.mjs'] },
  ]) {
    assert.notEqual(reasonToKeep({ ...report, ...change }), null);
  }
});
