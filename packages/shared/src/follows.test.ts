import { describe, expect, it } from 'vitest';

import { keepSeenRows, seasonStandingText } from './follows';

describe('keepSeenRows', () => {
  const a = { _id: 'a', name: 'A' };
  const b = { _id: 'b', name: 'B' };
  const c = { _id: 'c', name: 'C' };

  it('starts from the latest rows', () => {
    expect(keepSeenRows([], [a, b])).toEqual([a, b]);
  });

  it('keeps a row that has left the list, in its place', () => {
    expect(keepSeenRows([a, b, c], [a, c])).toEqual([a, b, c]);
  });

  it('appends new rows and takes the latest version of known ones', () => {
    const renamed = { _id: 'a', name: 'A2' };
    expect(keepSeenRows([a, b], [renamed, c])).toEqual([renamed, b, c]);
  });
});

describe('seasonStandingText', () => {
  it('reads like players-near-you', () => {
    expect(seasonStandingText({ seasonRank: 3, seasonPoints: 1470 })).toBe(
      'P3 · 1,470 pts',
    );
  });

  it('is null for a player with no standing', () => {
    expect(seasonStandingText({})).toBeNull();
  });
});
