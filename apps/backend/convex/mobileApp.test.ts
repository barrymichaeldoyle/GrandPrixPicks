import { describe, expect, it } from 'vitest';

import { versionPolicy } from './mobileApp';

describe('versionPolicy', () => {
  it('passes through well-formed values', () => {
    expect(
      versionPolicy({
        ios: '1.2.0',
        android: ' 1.2 ',
        reloadBefore: '2026-12-08T10:00:00Z',
      }),
    ).toEqual({
      minimumVersion: { ios: '1.2.0', android: '1.2' },
      reloadBundlesBefore: Date.UTC(2026, 11, 8, 10),
    });
  });

  it('ignores anything that does not parse, so a typo blocks nobody', () => {
    expect(
      versionPolicy({ ios: 'v1.2.0', android: '', reloadBefore: 'tomorrow' }),
    ).toEqual({
      minimumVersion: { ios: null, android: null },
      reloadBundlesBefore: null,
    });
    expect(versionPolicy({})).toEqual({
      minimumVersion: { ios: null, android: null },
      reloadBundlesBefore: null,
    });
  });
});
