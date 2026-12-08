import type { Id } from '@convex-generated/dataModel';
import { useEffect, useState } from 'react';

import { picksSignature } from '@/lib/picksSignature';
import {
  clearPredictionDraft,
  loadPredictionDraft,
  savePredictionDraft,
  type WebH2HDraft,
} from '@/lib/predictionDrafts';
import { useIsomorphicLayoutEffect } from '@/lib/useIsomorphicLayoutEffect';

/**
 * The duel calls the player made, restored from and written back to the device
 * draft. The H2H counterpart of `useTop5Draft`.
 *
 * Only explicit calls live here. Duels the Top 5 answers are layered on at
 * render (`deriveH2HSelection`), so a draft only ever holds what the player
 * actually chose, and a card that differs from the server only by inferred
 * calls leaves nothing on the device.
 */
export function useH2HDraft({
  draftKey,
  existingPicks,
}: {
  draftKey: string;
  existingPicks: Record<string, Id<'drivers'>> | undefined;
}) {
  const [explicitPicks, setExplicitPicks] = useState<
    Record<string, Id<'drivers'>>
  >(existingPicks ?? {});
  const [restoredDraftAt, setRestoredDraftAt] = useState<string | null>(null);
  const [hasHydratedDraft, setHasHydratedDraft] = useState(false);
  const [persistedSignature, setPersistedSignature] = useState(() =>
    picksSignature(existingPicks ?? {}),
  );

  // Before the paint, not after: eleven duels flipping from blank to answered
  // one frame late is the most visible version of that flash on the page.
  useIsomorphicLayoutEffect(() => {
    const draft = loadPredictionDraft<WebH2HDraft>(draftKey);
    if (draft && Object.keys(draft.selections).length > 0) {
      setExplicitPicks(draft.selections);
      setRestoredDraftAt(draft.updatedAt);
    } else {
      setExplicitPicks(existingPicks ?? {});
      setRestoredDraftAt(null);
    }
    setPersistedSignature(picksSignature(existingPicks ?? {}));
    setHasHydratedDraft(true);
  }, [draftKey, existingPicks]);

  const hasPlayerChanges = picksSignature(explicitPicks) !== persistedSignature;

  useEffect(() => {
    if (!hasHydratedDraft) {
      return;
    }

    if (hasPlayerChanges) {
      savePredictionDraft<WebH2HDraft>(draftKey, {
        selections: explicitPicks,
        updatedAt: new Date().toISOString(),
      });
      return;
    }

    clearPredictionDraft(draftKey);
  }, [draftKey, hasPlayerChanges, hasHydratedDraft, explicitPicks]);

  return {
    explicitPicks,
    setExplicitPicks,
    restoredDraftAt,
    setRestoredDraftAt,
    hasHydratedDraft,
    persistedSignature,
    setPersistedSignature,
  };
}
