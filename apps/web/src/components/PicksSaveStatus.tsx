import { Check, TriangleAlert } from 'lucide-react';
import type { ReactNode } from 'react';

import { Button } from './Button/Button';
import type { SaveState } from './PredictionForm/PredictionForm';

const COPY: Record<SaveState, string> = {
  unsaved: 'Saving your changes',
  saving: 'Saving',
  saved: 'Saved',
  error: 'Not saved. Try again',
};

/**
 * The receipt for an auto-saving picks form. Without it a silent write leaves
 * "Done" reading as "discard". `unsaved` and `saving` share a tone: to the
 * player both are "in flight".
 */
export function PicksSaveStatus({
  state,
  testId = 'picks-save-status',
}: {
  state: SaveState;
  /** `null` for a second copy that tests should not find. */
  testId?: string | null;
}) {
  const settled = state === 'saved';
  const failed = state === 'error';

  return (
    <p
      // Polite, not assertive: this narrates a background write, and a player
      // still reordering their picks should not be interrupted by it.
      aria-live="polite"
      data-testid={testId ?? undefined}
      className={`flex items-center gap-1.5 text-sm ${
        failed ? 'text-error' : 'text-text-muted'
      }`}
    >
      {settled ? (
        <Check size={16} className="shrink-0 text-accent" aria-hidden />
      ) : failed ? (
        <TriangleAlert size={16} className="shrink-0" aria-hidden />
      ) : (
        // Holds the icon's width while saving, so the tick arriving does not
        // nudge the words along.
        <span className="w-4 shrink-0" aria-hidden />
      )}
      {COPY[state]}
    </p>
  );
}

/**
 * The row under a Top 5 form: the next action, and the auto-save receipt.
 *
 * Completing the set used to mount this row from nothing, which shoved the
 * picker (and, in an overlay, the dialog itself) the moment the fifth driver
 * landed. The row is always in the layout; the button stays disabled until
 * the set is valid, and the receipt occupies its slot before it has anything
 * to say.
 */
export function PicksFormActionRow({
  complete,
  saveState,
  primaryLabel,
  onPrimary,
  primaryTestId,
  showSaveStatus = true,
  children,
}: {
  complete: boolean;
  saveState: SaveState;
  primaryLabel?: string;
  onPrimary?: () => void | Promise<void>;
  primaryTestId?: string;
  /**
   * Signed-out funnels still have to ask the player to submit; they are not
   * auto-saving, so the receipt would lie.
   */
  showSaveStatus?: boolean;
  children?: ReactNode;
}) {
  return (
    <div
      className="mx-auto mt-4 flex min-h-11 w-full max-w-md flex-col items-center gap-2 pb-4 sm:pb-0"
      data-testid="top5-handoff"
    >
      {children ??
        (primaryLabel ? (
          <Button
            variant="primary"
            size="lg"
            className="w-full px-3! max-sm:text-xl!"
            disabled={!complete}
            onClick={() => void onPrimary?.()}
            data-testid={primaryTestId}
          >
            {primaryLabel}
          </Button>
        ) : null)}
      {showSaveStatus ? (
        <div
          className={`min-h-5 ${complete ? '' : 'invisible'}`}
          aria-hidden={!complete}
        >
          <PicksSaveStatus state={complete ? saveState : 'saved'} />
        </div>
      ) : null}
    </div>
  );
}
