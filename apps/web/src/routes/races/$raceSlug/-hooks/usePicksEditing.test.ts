import { describe, expect, it } from 'vitest';

import { setEditingDirty, setEditingSession } from './usePicksEditing';

describe('picks editing state', () => {
  it('opens an edit clean', () => {
    expect(setEditingSession(null, 'quali')).toEqual({
      session: 'quali',
      dirty: false,
    });
  });

  it('closing discards the dirty marker', () => {
    const dirty = setEditingDirty(setEditingSession(null, 'race'), true);
    expect(dirty).toEqual({ session: 'race', dirty: true });
    expect(setEditingSession(dirty, null)).toBeNull();
  });

  it('moving to another session keeps the dirty marker', () => {
    expect(
      setEditingSession({ session: 'quali', dirty: true }, 'race'),
    ).toEqual({ session: 'race', dirty: true });
  });

  it('ignores dirty reports while nothing is being edited', () => {
    expect(setEditingDirty(null, true)).toBeNull();
  });

  it('returns the same state when the dirty marker is unchanged', () => {
    const prev = { session: 'sprint' as const, dirty: true };
    expect(setEditingDirty(prev, true)).toBe(prev);
  });
});
