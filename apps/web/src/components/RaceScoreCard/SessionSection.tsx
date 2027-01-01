import { Lock } from 'lucide-react';

import { formatPts } from '@/lib/points';
import type { SessionType } from '@/lib/sessions';
import { DefaultPicksLabel } from '@/components/seasonPicks/DefaultPicksLabel';
import { SESSION_LABELS } from '@/lib/sessions';
import { SessionPicksGrid } from './SessionPicksGrid';
import { SessionResultsTable } from './SessionResultsTable';
import type { SessionCardData } from './types';

interface SessionSectionProps {
  sessionType: SessionType;
  sessionData: SessionCardData;
  variant: 'full' | 'compact';
  onEditSession?: (session: SessionType) => void;
  extraContent?: React.ReactNode;
  extraPoints?: number;
}

export function SessionSection({
  sessionType,
  sessionData,
  variant,
  onEditSession,
  extraContent,
  extraPoints = 0,
}: SessionSectionProps) {
  // Hidden session (visitor before lock)
  if (sessionData.isHidden) {
    return (
      <div className="night-row flex items-center gap-2 px-3 py-2.5">
        <span className="text-sm font-medium text-text-muted">
          {SESSION_LABELS[sessionType]}
        </span>
        <span className="text-text-muted/30">&middot;</span>
        <Lock className="h-3 w-3 text-text-muted/40" />
        <span className="text-xs text-text-muted">Hidden until lock</span>
      </div>
    );
  }

  const showEditButton =
    !sessionData.isLocked && !sessionData.hasResults && onEditSession;
  const showResultsTable =
    variant === 'full' &&
    sessionData.fullClassification &&
    sessionData.hasResults;
  const showSessionHeader = variant === 'compact';
  const totalSessionPoints =
    sessionData.points != null ? sessionData.points + extraPoints : null;

  return (
    <div>
      {showSessionHeader && (
        <div className="mb-2.5 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold text-text">
              {SESSION_LABELS[sessionType]}
            </span>
            {showEditButton && (
              <button
                type="button"
                onClick={() => onEditSession(sessionType)}
                className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-xs font-medium text-accent transition-colors hover:bg-accent-muted/50"
                title={`Edit ${SESSION_LABELS[sessionType]}`}
              >
                <span className="hidden sm:inline">Edit</span>
              </button>
            )}
          </div>
          {totalSessionPoints != null && (
            <span className="text-sm font-semibold text-accent">
              {formatPts(totalSessionPoints)}
            </span>
          )}
        </div>
      )}

      {/* Picks grid */}
      {sessionData.picks.length > 0 &&
        (variant === 'compact' ? (
          <div className="pt-2">
            <div className="mb-2 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold text-text-muted">Top 5</span>
                {sessionData.isDefault ? <DefaultPicksLabel /> : null}
              </div>
              {sessionData.points != null ? (
                <span className="text-xs font-semibold text-accent">
                  {formatPts(sessionData.points)}
                </span>
              ) : null}
            </div>
            <SessionPicksGrid
              picks={sessionData.picks}
              breakdown={sessionData.breakdown}
            />
          </div>
        ) : (
          <>
            {sessionData.isDefault ? (
              <DefaultPicksLabel className="mb-2" />
            ) : null}
            <SessionPicksGrid
              picks={sessionData.picks}
              breakdown={sessionData.breakdown}
            />
          </>
        ))}

      {/* No picks message */}
      {sessionData.picks.length === 0 && (
        <p className="text-base font-bold text-text-muted">No picks</p>
      )}

      {extraContent ? <div className="mt-3">{extraContent}</div> : null}

      {/* Full results table (full variant only) */}
      {showResultsTable && (
        <div className="mt-6">
          <SessionResultsTable
            classification={sessionData.fullClassification!}
            breakdown={sessionData.breakdown}
          />
        </div>
      )}
    </div>
  );
}
