import { describe, expect, it } from 'vitest';

import {
  compareVersions,
  isBelowMinimum,
  shouldReloadBundle,
} from './appUpdate';

describe('compareVersions', () => {
  it('compares each part numerically', () => {
    expect(compareVersions('1.10.0', '1.9.9')).toBe(1);
    expect(compareVersions('1.2', '1.2.0')).toBe(0);
    expect(compareVersions('1.1.1', '1.2.0')).toBe(-1);
  });
});

describe('isBelowMinimum', () => {
  it('blocks only a known version below the minimum', () => {
    expect(isBelowMinimum('1.1.1', '1.2.0')).toBe(true);
    expect(isBelowMinimum('1.2.0', '1.2.0')).toBe(false);
    expect(isBelowMinimum('1.3.0', '1.2.0')).toBe(false);
  });

  it('never blocks when either side is unknown', () => {
    expect(isBelowMinimum(null, '1.2.0')).toBe(false);
    expect(isBelowMinimum('1.1.1', null)).toBe(false);
    expect(isBelowMinimum('1.1.1-beta', '1.2.0')).toBe(false);
  });
});

describe('shouldReloadBundle', () => {
  const cutOff = Date.UTC(2026, 11, 8);

  it('reloads a bundle published before the cut-off, once', () => {
    expect(
      shouldReloadBundle({
        runningCreatedAt: cutOff - 1,
        reloadBefore: cutOff,
        alreadyReloadedFor: null,
      }),
    ).toBe(true);
    expect(
      shouldReloadBundle({
        runningCreatedAt: cutOff - 1,
        reloadBefore: cutOff,
        alreadyReloadedFor: cutOff,
      }),
    ).toBe(false);
  });

  it('leaves a current bundle, or no cut-off, alone', () => {
    expect(
      shouldReloadBundle({
        runningCreatedAt: cutOff + 1,
        reloadBefore: cutOff,
        alreadyReloadedFor: null,
      }),
    ).toBe(false);
    expect(
      shouldReloadBundle({
        runningCreatedAt: cutOff - 1,
        reloadBefore: null,
        alreadyReloadedFor: null,
      }),
    ).toBe(false);
  });
});
