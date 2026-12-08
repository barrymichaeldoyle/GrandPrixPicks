import { parseAmendmentSourceUrl } from '@grandprixpicks/shared/amendmentSource';
import { useState } from 'react';

import { useCallbackRef } from '@/hooks/useCallbackRef';

export type UpdateMode = 'correction' | 'amendment';

/**
 * How a republish goes out. Republishing an existing result is either a quiet
 * data-entry fix or an official amendment that notifies players (with a
 * required note and an optional source link).
 */
export function useAmendmentForm({ hasResult }: { hasResult: boolean }) {
  const [updateMode, setUpdateMode] = useState<UpdateMode>('correction');
  const [amendmentNote, setAmendmentNote] = useState('');
  const [amendmentSourceUrl, setAmendmentSourceUrl] = useState('');
  // Auto-reconciliation re-checks this session against the official feed for
  // three days after publication. Opt out when the feed is wrong and the
  // hand-entered order should stand.
  const [pauseRecheck, setPauseRecheck] = useState(false);

  /** Back to a quiet correction with nothing filled in. Stable identity. */
  const reset = useCallbackRef(() => {
    setUpdateMode('correction');
    setAmendmentNote('');
    setAmendmentSourceUrl('');
    // Per session like the rest. Its checkbox only renders on a published
    // session, so a tick carried over to an unpublished one was invisible and
    // still paused that session's reconciliation on publish.
    setPauseRecheck(false);
  });

  const isAmendment = hasResult && updateMode === 'amendment';
  const trimmedAmendmentNote = amendmentNote.trim();
  const amendmentNoteMissing = isAmendment && trimmedAmendmentNote.length === 0;
  const trimmedAmendmentSourceUrl = amendmentSourceUrl.trim();
  const amendmentSourceUrlInvalid =
    isAmendment &&
    trimmedAmendmentSourceUrl.length > 0 &&
    !parseAmendmentSourceUrl(trimmedAmendmentSourceUrl);

  return {
    updateMode,
    setUpdateMode,
    amendmentNote,
    setAmendmentNote,
    amendmentSourceUrl,
    setAmendmentSourceUrl,
    pauseRecheck,
    setPauseRecheck,
    reset,
    isAmendment,
    amendmentNoteMissing,
    amendmentSourceUrlInvalid,
    /** The amendment fields of the publish mutation's arguments. */
    publishArgs: {
      amendmentNote: isAmendment ? trimmedAmendmentNote : undefined,
      amendmentSourceUrl:
        isAmendment && trimmedAmendmentSourceUrl
          ? trimmedAmendmentSourceUrl
          : undefined,
      pauseRecheck,
    },
  };
}
