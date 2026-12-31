import { describe, expect, it } from 'vitest';

import { trackFloor, trackProgress } from './trackProgress';

describe('trackProgress', () => {
  it('puts the leader at the end and scales the rest', () => {
    expect(trackProgress(20, 20)).toBe(1);
    expect(trackProgress(5, 20)).toBe(0.25);
    expect(trackProgress(150, 200, 100)).toBe(0.5);
  });

  it('stays on the track when nobody has scored or a score is below the floor', () => {
    expect(trackProgress(0, 0)).toBe(0);
    expect(trackProgress(50, 200, 100)).toBe(0);
  });
});

describe('trackFloor', () => {
  it('sits a little under last place and never below zero', () => {
    expect(trackFloor([200, 150, 100])).toBe(85);
    expect(trackFloor([20, 1])).toBe(0);
    expect(trackFloor([])).toBe(0);
  });
});
