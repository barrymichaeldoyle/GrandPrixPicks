import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findOffSeason } from './off-season.mjs';

const at = (iso) => Date.parse(iso);
const abuDhabi = {
  slug: 'abu-dhabi-2026',
  season: 2026,
  round: 23,
  status: 'finished',
  raceStartAt: at('2026-12-06T13:00:00Z'),
};
const bahrain = {
  slug: 'bahrain-2027',
  season: 2027,
  round: 1,
  status: 'upcoming',
  raceStartAt: at('2027-03-14T15:00:00Z'),
};
const saudi = {
  slug: 'saudi-arabia-2027',
  season: 2027,
  round: 2,
  status: 'upcoming',
  raceStartAt: at('2027-03-28T17:00:00Z'),
};

test('finds the races either side of the break and when picks open', () => {
  // Order as stored must not matter.
  const off = findOffSeason(
    [saudi, bahrain, abuDhabi],
    at('2027-01-01T16:00:00Z'),
  );
  assert.equal(off.lastRace.slug, 'abu-dhabi-2026');
  assert.equal(off.nextRace.slug, 'bahrain-2027');
  assert.equal(off.picksOpenAt, at('2027-02-24T00:00:00Z'));
});

test('has no opening time once it has passed', () => {
  const off = findOffSeason([abuDhabi, bahrain], at('2027-02-25T00:00:00Z'));
  assert.equal(off.picksOpenAt, null);
});

test('still answers before the next season is seeded', () => {
  const off = findOffSeason([abuDhabi], at('2026-12-20T00:00:00Z'));
  assert.equal(off.lastRace.slug, 'abu-dhabi-2026');
  assert.equal(off.nextRace, null);
  assert.equal(off.picksOpenAt, null);
});

test('skips cancelled races and scenario fixtures', () => {
  const off = findOffSeason(
    [
      abuDhabi,
      { ...bahrain, status: 'cancelled' },
      { ...bahrain, slug: 'scenario-a11y-2027' },
      saudi,
    ],
    at('2027-01-01T00:00:00Z'),
  );
  assert.equal(off.nextRace.slug, 'saudi-arabia-2027');
});

test('is null for an empty calendar', () => {
  assert.equal(findOffSeason([], 0), null);
});
