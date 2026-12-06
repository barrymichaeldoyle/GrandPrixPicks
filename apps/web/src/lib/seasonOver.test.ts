import { describe, expect, it } from 'vitest';

import { isSeasonOver } from './seasonOver';

describe('isSeasonOver', () => {
  it('is true once every round has run or been cancelled', () => {
    expect(
      isSeasonOver([{ status: 'finished' }, { status: 'cancelled' }], null),
    ).toBe(true);
  });

  it('is false while a round is still to run', () => {
    expect(
      isSeasonOver([{ status: 'finished' }, { status: 'upcoming' }], null),
    ).toBe(false);
    expect(isSeasonOver([{ status: 'finished' }], { round: 2 })).toBe(false);
  });

  it('is false for a calendar with no rounds yet', () => {
    expect(isSeasonOver([], null)).toBe(false);
  });
});
