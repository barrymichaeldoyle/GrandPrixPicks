import type { Id } from '@convex-generated/dataModel';

import type { SessionOutcome } from '../-hooks/useAdminAction';

/** What live timing said when the admin pressed "Preview from live timing". */
export type LivePreviewResult = {
  ok: boolean;
  message: string;
  provisional?: boolean;
  settled?: boolean;
  settledAt?: number;
  order?: {
    position: number;
    driverId: Id<'drivers'>;
    driverNumber: number;
    code: string;
    displayName: string;
    team: string;
    blocked: boolean;
  }[];
  stewardsMessages?: string[];
};

/**
 * The last live-timing preview, kept per session: switching tabs must never
 * show one session's grid under another's heading.
 */
export type LivePreview = SessionOutcome<LivePreviewResult>;

export function LivePreviewCard({ livePreview }: { livePreview: LivePreview }) {
  return (
    <div className="mt-3 rounded-lg border border-border-strong bg-surface-sunken p-3">
      <p
        className={`text-sm font-medium ${
          livePreview.ok
            ? livePreview.provisional
              ? 'text-amber-300'
              : 'text-emerald-300'
            : 'text-red-300'
        }`}
      >
        {livePreview.message}
      </p>
      {livePreview.ok && livePreview.settled === false && (
        <p className="mt-1 text-xs text-amber-300">
          The position feed is still settling. It is only trusted from{' '}
          {livePreview.settledAt
            ? new Date(livePreview.settledAt).toLocaleTimeString()
            : 'shortly after the flag'}
          . Check every place against the broadcast before publishing.
        </p>
      )}
      {livePreview.stewardsMessages &&
        livePreview.stewardsMessages.length > 0 && (
          <ul className="mt-2 space-y-1">
            {livePreview.stewardsMessages.map((entry) => (
              <li key={entry} className="text-xs text-amber-200">
                {entry}
              </li>
            ))}
          </ul>
        )}
      {livePreview.order && (
        <ol className="mt-3 grid grid-cols-1 gap-x-6 gap-y-1 sm:grid-cols-2">
          {livePreview.order.map((entry) => (
            <li
              key={entry.driverId}
              className={`flex items-baseline gap-2 text-sm ${
                entry.blocked ? 'text-amber-300' : 'text-text'
              }`}
            >
              <span className="w-6 shrink-0 text-right text-text-muted tabular-nums">
                {entry.position}
              </span>
              <span className="font-medium">{entry.code}</span>
              <span className="truncate text-text-muted">
                {entry.displayName}
              </span>
              {entry.blocked && (
                <span className="shrink-0 text-xs">under investigation</span>
              )}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
