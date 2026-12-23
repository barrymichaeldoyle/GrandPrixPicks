import { describe, expect, it } from 'vitest';

import {
  seasonPicksAnnounced,
  seasonPicksBoardVisible,
  seasonPicksEdited,
  seasonPicksLocked,
  seasonPicksRowLabel,
} from './seasonPicks';

const LOCK = Date.UTC(2027, 1, 24);
const BEFORE = LOCK - 1;
const NEW_YEAR = Date.UTC(2027, 0, 1);

const announced = {
  announced: true,
  announcedAt: NEW_YEAR,
  season: 2027,
  lockAt: LOCK,
  isLocked: false,
};
// A season that is never announced within these tests.
const unannounced = {
  announced: false,
  announcedAt: Date.UTC(2099, 0, 1),
  season: null,
  lockAt: null,
  isLocked: false,
};

describe('seasonPicksAnnounced', () => {
  it('shows nothing while loading, unannounced or signed out', () => {
    expect(seasonPicksAnnounced(undefined, true, BEFORE)).toBe(false);
    expect(seasonPicksAnnounced(null, true, BEFORE)).toBe(false);
    expect(seasonPicksAnnounced(unannounced, true, BEFORE)).toBe(false);
    expect(seasonPicksAnnounced(announced, false, BEFORE)).toBe(false);
  });

  it('shows the surfaces once the server says announced', () => {
    expect(seasonPicksAnnounced(announced, true, BEFORE)).toBe(true);
  });

  it('trusts the device clock over a cached "not yet"', () => {
    const cached = { ...announced, announced: false };
    expect(seasonPicksAnnounced(cached, true, NEW_YEAR - 1)).toBe(false);
    expect(seasonPicksAnnounced(cached, true, NEW_YEAR)).toBe(true);
  });
});

describe('seasonPicksLocked', () => {
  it('takes the server answer or the device clock, whichever says locked', () => {
    expect(seasonPicksLocked(announced, BEFORE)).toBe(false);
    expect(seasonPicksLocked(announced, LOCK)).toBe(true);
    expect(seasonPicksLocked({ ...announced, isLocked: true }, BEFORE)).toBe(
      true,
    );
    expect(seasonPicksLocked(unannounced, LOCK)).toBe(false);
  });
});

describe('seasonPicksBoardVisible', () => {
  it('only once announced and locked', () => {
    expect(seasonPicksBoardVisible(undefined, LOCK)).toBe(false);
    expect(seasonPicksBoardVisible(unannounced, LOCK)).toBe(false);
    expect(seasonPicksBoardVisible(announced, BEFORE)).toBe(false);
    expect(seasonPicksBoardVisible(announced, LOCK)).toBe(true);
  });
});

describe('seasonPicksRowLabel', () => {
  it('reads rank, player, picks and points', () => {
    expect(
      seasonPicksRowLabel({
        rank: 2,
        name: 'max',
        points: 1,
        isViewer: true,
        topFiveCodes: ['NOR', 'VER'],
      }),
    ).toBe('Rank 2. max, you. Championship Top 5: NOR, VER. 1 point');
  });

  it('leaves out rank and points before the first result', () => {
    expect(
      seasonPicksRowLabel({
        rank: null,
        name: 'max',
        points: null,
        isViewer: false,
        topFiveCodes: [],
      }),
    ).toBe('max');
  });
});

describe('seasonPicksEdited', () => {
  const saved = { topFive: ['a', 'b'], selections: { McLaren: 'a' } };

  it('is false for the picks as they were opened', () => {
    expect(
      seasonPicksEdited(saved, {
        topFive: ['a', 'b'],
        selections: { McLaren: 'a', Ferrari: undefined },
      }),
    ).toBe(false);
  });

  it('counts a reorder, a changed team and a cleared team', () => {
    expect(seasonPicksEdited(saved, { ...saved, topFive: ['b', 'a'] })).toBe(
      true,
    );
    expect(
      seasonPicksEdited(saved, { ...saved, selections: { McLaren: 'b' } }),
    ).toBe(true);
    expect(seasonPicksEdited(saved, { ...saved, selections: {} })).toBe(true);
  });
});
