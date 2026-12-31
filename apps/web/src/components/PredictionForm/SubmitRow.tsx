import { Check } from 'lucide-react';

import { Button } from '../Button/Button';

/** The default save button and its result line, when no parent replaces them. */
export function SubmitRow({
  showSaving,
  saved,
  picksLeft,
  disabled,
  isAuthenticated,
  isEdit,
  showSuccess,
  errorMessage,
  onSubmit,
}: {
  /** A save the player asked for is in flight (auto-saves stay quiet). */
  showSaving: boolean;
  /** The picks on screen already match the saved ones. */
  saved: boolean;
  /**
   * Slots still empty. While any are, the button names what it is waiting
   * for: a greyed save button on an empty form read as a
   * sign-in wall in front of a picker nobody had touched yet.
   */
  picksLeft: number;
  disabled: boolean;
  isAuthenticated: boolean;
  isEdit: boolean;
  showSuccess: boolean;
  /** Set when the last save failed. */
  errorMessage: string | null;
  onSubmit: () => void;
}) {
  return (
    <div className="mt-5 flex flex-col items-center gap-3">
      <Button
        variant="primary"
        size="lg"
        className="w-full max-w-md"
        loading={showSaving}
        saved={saved}
        disabled={disabled}
        onClick={onSubmit}
        data-testid="submit-prediction"
      >
        {saved ? <Check size={24} className="mr-2 shrink-0" /> : null}
        {/* The label keeps its own element: browser translation replaces text
            nodes, and React throws when it removes or inserts beside one. */}
        <span>
          {saved
            ? 'Saved'
            : showSaving
              ? 'Saving...'
              : picksLeft > 0
                ? pickMoreLabel(picksLeft)
                : !isAuthenticated
                  ? // Not "Sign in to save": most visitors here have no account,
                    // and in the 30 days to 2026-12-02 about 40 finished a Top 5
                    // and 7 pressed that. The line below says what pressing it
                    // costs.
                    'Save your picks'
                  : isEdit
                    ? 'Save changes'
                    : 'Save picks'}
        </span>
      </Button>

      {!isAuthenticated && picksLeft === 0 && !saved && (
        <p
          className="w-full text-center text-sm text-text-muted"
          data-testid="guest-save-note"
        >
          {GUEST_SAVE_NOTE}
        </p>
      )}

      {showSuccess && (
        <span className="sr-only" aria-live="polite">
          Picks saved
        </span>
      )}

      {errorMessage !== null && (
        <span
          className="text-sm text-error"
          data-testid="submit-error"
          aria-live="assertive"
        >
          {errorMessage}
        </span>
      )}
    </div>
  );
}

/** What a signed-out visitor is told beside a save button. */
export const GUEST_SAVE_NOTE = 'Free with an email. Scored after each session.';

export function pickMoreLabel(picksLeft: number): string {
  if (picksLeft >= 5) {
    return 'Pick 5 drivers';
  }
  return picksLeft === 1
    ? 'Pick 1 more driver'
    : `Pick ${picksLeft} more drivers`;
}
