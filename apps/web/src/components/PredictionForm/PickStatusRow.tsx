import { PicksSaveStatus } from '../PicksSaveStatus';
import type { SaveState } from './PredictionForm';

/**
 * The row between the podium and the tray. Quiet while there are blocks to
 * fill, because the yellow one already says what is next; a full podium says
 * how to change it, and whether it is saved. Always in the layout, so the
 * fifth pick moves nothing.
 *
 * One live region whose text changes, rather than two that swap, so a screen
 * reader hears each pick land ("2 left").
 */
export function PickStatusRow({
  pickCount,
  saveState = null,
}: {
  pickCount: number;
  /** The auto-save receipt, for a form that shows one here. */
  saveState?: SaveState | null;
}) {
  const full = pickCount >= 5;
  return (
    <div className="flex min-h-9 items-center justify-center gap-x-4 text-sm text-text-muted">
      <span
        className={full ? '' : 'sr-only'}
        aria-live="polite"
        data-testid={full ? undefined : 'picks-remaining'}
      >
        {full ? 'Tap a pick to remove it' : `${5 - pickCount} left`}
      </span>
      {full && saveState ? <PicksSaveStatus state={saveState} /> : null}
    </div>
  );
}
