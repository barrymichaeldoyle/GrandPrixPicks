import type { api } from '@convex-generated/api';
import type { FunctionReturnType } from 'convex/server';
import {
  Check,
  CircleAlert,
  ListChecks,
  Loader2,
  RefreshCw,
} from 'lucide-react';

import { Button } from '@/components/Button/Button';

import type { SessionOutcome } from '../-hooks/useAdminAction';
import type { LivePreview } from './LivePreviewCard';
import { LivePreviewCard } from './LivePreviewCard';

export type OpenF1PollStatus = NonNullable<
  FunctionReturnType<typeof api.openF1Results.getAdminPollStatus>
>;

/** The answer to the last "Fetch results now", kept per session. */
export type FetchNowOutcome = SessionOutcome<{ ok: boolean; message: string }>;

/**
 * The OpenF1 fallback for a session with no result yet: poll status, the
 * unattended toggle, and the two manual reads (fetch and live preview).
 * `livePreview` and `fetchNowOutcome` are already narrowed to the selected
 * session.
 */
export function OpenF1FallbackPanel({
  openF1Fallback,
  isUpdatingUnattended,
  onUnattendedChange,
  isFetchingNow,
  onFetchNow,
  fetchNowOutcome,
  isPreviewingLive,
  onPreviewLive,
  livePreview,
}: {
  openF1Fallback: OpenF1PollStatus;
  isUpdatingUnattended: boolean;
  onUnattendedChange: (enabled: boolean) => void;
  isFetchingNow: boolean;
  onFetchNow: () => void;
  fetchNowOutcome: FetchNowOutcome | null;
  isPreviewingLive: boolean;
  onPreviewLive: () => void;
  livePreview: LivePreview | null;
}) {
  return (
    <div className="mb-4 rounded-lg border border-border bg-surface-muted p-4">
      <div className="flex items-start gap-3">
        {openF1Fallback.poll?.status === 'polling' ? (
          <Loader2 className="mt-0.5 h-5 w-5 shrink-0 animate-spin text-text-muted" />
        ) : (
          <CircleAlert className="mt-0.5 h-5 w-5 shrink-0 text-text-muted" />
        )}
        <div className="min-w-0">
          <p className="text-sm font-medium text-text">
            OpenF1 fallback:{' '}
            {openF1Fallback.poll?.status.replaceAll('_', ' ') ?? 'scheduled'}
          </p>
          <p className="mt-1 text-sm text-slate-300">
            Automatic polling starts{' '}
            {new Date(openF1Fallback.firstAttemptAt).toLocaleString()} and stops
            at {new Date(openF1Fallback.deadlineAt).toLocaleString()}. Manual
            publication always takes priority.
          </p>
          <label className="mt-3 flex cursor-pointer items-start gap-2 text-sm text-slate-200">
            <input
              type="checkbox"
              checked={openF1Fallback.unattended}
              disabled={isUpdatingUnattended}
              onChange={(event) => onUnattendedChange(event.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-slate-500 bg-slate-800 text-yellow-400 disabled:cursor-wait"
            />
            <span>
              I won&apos;t be watching this session live
              <span className="mt-0.5 block text-xs text-slate-400">
                From the estimated finish until results publish, show a banner
                saying they&apos;ll arrive around 45 minutes later.
              </span>
            </span>
          </label>
          {openF1Fallback.poll && openF1Fallback.poll.attemptCount > 0 && (
            <p className="mt-1 text-xs text-slate-400">
              {openF1Fallback.poll.attemptCount}{' '}
              {openF1Fallback.poll.attemptCount === 1 ? 'attempt' : 'attempts'}
              {openF1Fallback.poll.lastError
                ? ` · ${openF1Fallback.poll.lastError}`
                : ''}
            </p>
          )}

          {/* Run the fetch the cron would run, now. Useful the moment
              a session is done and the wait for the next 5-minute tick
              (or for the first-attempt window to open at all) is the
              only thing standing between players and their scores. */}
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <Button
              type="button"
              size="sm"
              variant="secondary"
              leftIcon={RefreshCw}
              disabled={isFetchingNow}
              onClick={onFetchNow}
            >
              {isFetchingNow ? 'Fetching from OpenF1...' : 'Fetch results now'}
            </Button>
            <span className="text-xs text-slate-400">
              Publishes automatically if OpenF1 already has the classification.
            </span>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              leftIcon={ListChecks}
              disabled={isPreviewingLive}
              onClick={onPreviewLive}
            >
              {isPreviewingLive
                ? 'Reading live timing...'
                : 'Preview from live timing'}
            </Button>
            <span className="text-xs text-slate-400">
              Fills the grid below from the live feed. Nothing is published
              until you press Publish.
            </span>
          </div>

          {livePreview && <LivePreviewCard livePreview={livePreview} />}
          {fetchNowOutcome && (
            <p
              role="status"
              className={`mt-2 flex items-start gap-2 text-sm ${
                fetchNowOutcome.ok ? 'text-emerald-300' : 'text-red-300'
              }`}
            >
              {fetchNowOutcome.ok ? (
                <Check className="mt-0.5 h-4 w-4 shrink-0" />
              ) : (
                <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" />
              )}
              <span>{fetchNowOutcome.message}</span>
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
