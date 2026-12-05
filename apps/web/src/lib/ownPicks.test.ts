import type { Id } from '@convex-generated/dataModel';
import { describe, expect, it } from 'vitest';

import { ownTop5BySession } from './ownPicks';

const PICKS = ['a', 'b', 'c', 'd', 'e'] as Id<'drivers'>[];

describe('ownTop5BySession', () => {
  it('returns the picks unchanged for a player without default picks', () => {
    const predictions = { quali: PICKS, race: PICKS };
    expect(ownTop5BySession({ predictions, defaultSessions: [] })).toBe(
      predictions,
    );
    expect(ownTop5BySession({ predictions })).toBe(predictions);
  });

  it('drops the sessions a lock filled from default picks', () => {
    expect(
      ownTop5BySession({
        predictions: { quali: PICKS, race: PICKS },
        defaultSessions: ['quali'],
      }),
    ).toEqual({ quali: null, race: PICKS });
  });

  it('answers empty for no answer', () => {
    expect(ownTop5BySession(null)).toEqual({});
    expect(ownTop5BySession(undefined)).toEqual({});
  });
});
