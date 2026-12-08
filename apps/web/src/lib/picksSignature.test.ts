import { describe, expect, it } from 'vitest';

import { picksSignature } from './picksSignature';

describe('picksSignature', () => {
  it('keeps Top 5 order significant', () => {
    expect(picksSignature(['a', 'b'])).not.toBe(picksSignature(['b', 'a']));
    expect(picksSignature(['a', 'b'])).toBe(JSON.stringify(['a', 'b']));
  });

  it('ignores key order for duel picks', () => {
    expect(picksSignature({ m1: 'a', m2: 'b' })).toBe(
      picksSignature({ m2: 'b', m1: 'a' }),
    );
  });

  it('tells duel picks apart by value', () => {
    expect(picksSignature({ m1: 'a' })).not.toBe(picksSignature({ m1: 'b' }));
  });

  it('gives an empty list and an empty record the same signature', () => {
    // Both forms compare against "nothing saved yet" this way.
    expect(picksSignature([])).toBe('[]');
    expect(picksSignature({})).toBe('[]');
  });
});
