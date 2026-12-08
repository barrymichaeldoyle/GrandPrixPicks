import { describe, expect, it } from 'vitest';

import { scoreBand } from './scoring';

describe('scoreBand', () => {
  it('maps points to their band', () => {
    expect(scoreBand(5)).toBe('exact');
    expect(scoreBand(3)).toBe('near');
    expect(scoreBand(1)).toBe('top5');
    expect(scoreBand(0)).toBe('miss');
  });

  it('treats an unknown score as a miss', () => {
    expect(scoreBand(2)).toBe('miss');
  });
});
