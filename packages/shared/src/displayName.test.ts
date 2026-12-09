import { describe, expect, it } from 'vitest';
import { ANONYMOUS_NAME, hasProfile } from './displayName';

describe('hasProfile', () => {
  it('rejects the placeholder boards use for a player without a username', () => {
    expect(hasProfile(ANONYMOUS_NAME)).toBe(false);
    expect(hasProfile(undefined)).toBe(false);
    expect(hasProfile('')).toBe(false);
  });

  it('accepts a real username', () => {
    expect(hasProfile('dominic')).toBe(true);
  });
});
