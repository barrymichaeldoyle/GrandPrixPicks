import { Check, Loader2, Save } from 'lucide-react';
import type { ReactNode } from 'react';

import type { SessionType } from '@/lib/sessions';
import { SESSION_LABELS } from '@/lib/sessions';

/**
 * The publish button and what sits beside it. `children` (the share actions)
 * go between the "Scored" badge and the hints.
 */
export function PublishActions({
  selectedSession,
  onPublish,
  disabled,
  isPublishing,
  scoringStatus,
  isAmendment,
  hasResult,
  allFilled,
  driverCount,
  amendmentNoteMissing,
  children,
}: {
  selectedSession: SessionType;
  onPublish: () => void;
  disabled: boolean;
  isPublishing: boolean;
  scoringStatus: string | undefined;
  isAmendment: boolean;
  hasResult: boolean;
  allFilled: boolean;
  driverCount: number;
  amendmentNoteMissing: boolean;
  children?: ReactNode;
}) {
  return (
    <div className="flex items-center gap-4">
      <button
        onClick={onPublish}
        disabled={disabled}
        className="flex items-center gap-2 rounded-lg bg-yellow-500 px-6 py-3 font-semibold text-black transition-colors hover:bg-yellow-600 disabled:cursor-not-allowed disabled:bg-surface-hover"
      >
        {isPublishing ? (
          <>
            <Loader2 size={20} className="animate-spin" />
            Publishing...
          </>
        ) : scoringStatus === 'scoring' ? (
          <>
            <Loader2 size={20} className="animate-spin" />
            Scoring in progress...
          </>
        ) : isAmendment ? (
          <>
            <Save size={20} />
            Publish {SESSION_LABELS[selectedSession]} Amendment
          </>
        ) : hasResult ? (
          <>
            <Save size={20} />
            Silently Correct {SESSION_LABELS[selectedSession]} Results
          </>
        ) : (
          <>
            <Save size={20} />
            Publish {SESSION_LABELS[selectedSession]} Results
          </>
        )}
      </button>
      {scoringStatus === 'complete' && (
        <span className="flex items-center gap-1.5 text-sm text-emerald-400">
          <Check size={16} />
          Scored
        </span>
      )}
      {children}
      {!allFilled && (
        <span className="text-sm text-text-muted">
          Fill all {driverCount} positions to publish
        </span>
      )}
      {allFilled && amendmentNoteMissing && (
        <span className="text-sm text-text-muted">
          Add an amendment note to publish
        </span>
      )}
    </div>
  );
}
