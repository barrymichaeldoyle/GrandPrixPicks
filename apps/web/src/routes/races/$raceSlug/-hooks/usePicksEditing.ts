import { useState } from 'react';

import type { SessionType } from '@/lib/sessions';
import type { PicksEditingState } from '../-components/types';

/**
 * Which session a picks flow is editing, and whether that edit is dirty. The
 * dirty marker lives inside the open edit, so closing the editor discards it
 * in the same update: there is nothing to reset afterwards.
 */
export type EditingSession = { session: SessionType; dirty: boolean } | null;

export function setEditingSession(
  prev: EditingSession,
  session: SessionType | null,
): EditingSession {
  if (session === null) {
    return null;
  }
  // Moving the editor to another session keeps the open edit's dirty marker,
  // as it did when the two were separate pieces of state.
  return { session, dirty: prev?.dirty ?? false };
}

export function setEditingDirty(
  prev: EditingSession,
  dirty: boolean,
): EditingSession {
  if (prev === null || prev.dirty === dirty) {
    return prev;
  }
  return { ...prev, dirty };
}

/**
 * Controlled editing state for one picks flow (Top 5 or H2H), shaped as the
 * `PicksEditingState` the race page hands down. `close` ends the edit.
 */
export function usePicksEditing(): PicksEditingState & { close: () => void } {
  const [editing, setEditing] = useState<EditingSession>(null);

  // Built once so the callbacks keep one identity, as the `useState` setters
  // they replace did: the forms report dirty state from effects.
  const [callbacks] = useState(() => ({
    onSessionChange: (session: SessionType | null) =>
      setEditing((prev) => setEditingSession(prev, session)),
    onDirtyChange: (dirty: boolean) =>
      setEditing((prev) => setEditingDirty(prev, dirty)),
    close: () => setEditing(null),
  }));

  return {
    ...callbacks,
    session: editing?.session ?? null,
    hasUnsavedChanges: editing?.dirty ?? false,
  };
}
