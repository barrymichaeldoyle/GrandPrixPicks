import { describe, expect, it } from 'vitest';

import { topFivePositions } from './topFivePositions';

describe('topFivePositions', () => {
  it('numbers each pick by its slot, from 1', () => {
    expect(topFivePositions(['a', 'b', 'c'])).toEqual({ a: 1, b: 2, c: 3 });
  });

  it('is empty for no picks', () => {
    expect(topFivePositions([])).toEqual({});
  });
});
