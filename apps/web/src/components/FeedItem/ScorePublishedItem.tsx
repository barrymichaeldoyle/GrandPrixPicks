import { Link } from '@tanstack/react-router';
import { useState } from 'react';

import { formatPts } from '@/lib/points';
import { useConstructorOrder } from '@/hooks/useConstructorOrder';
import { Button } from '../Button/Button';
import type { FeedEvent } from './types';
import { H2HPicksDialog } from './H2HPicksDialog';
import { PickSlot } from './PickSlot';
import { PlayerMark } from './PlayerMark';
import { UserLink } from './UserLink';
import {
  SESSION_LABELS,
  eventTotalPoints,
  formatRelativeTime,
} from './helpers';

export function ScorePublishedItem({
  event,
  grouped,
  hideIdentity = false,
}: {
  event: FeedEvent;
  grouped?: boolean;
  /** A profile already identifies the player and groups these by race. */
  hideIdentity?: boolean;
}) {
  const [h2hOpen, setH2hOpen] = useState(false);
  // Subscribed here rather than inside the dialog: the order has to be in hand
  // before the dialog opens, or its placeholder rows sort by last season and
  // reshuffle when the picks land.
  const teamOrder = useConstructorOrder();
  const isLocked = event.type === 'session_locked';
  const isAmended = event.type === 'results_amended';

  const picks = [...(event.picks ?? [])].sort(
    (a, b) => a.predictedPosition - b.predictedPosition,
  );
  const h2hButton =
    event.raceId && event.sessionType && event.userId ? (
      <Button
        size="inline"
        variant="secondary"
        className="shrink-0"
        onClick={() => setH2hOpen(true)}
      >
        {!isLocked && event.h2hScore
          ? `Team-mates ${event.h2hScore.correctPicks}/${event.h2hScore.totalPicks}`
          : 'Team-mates'}
      </Button>
    ) : null;
  const total =
    !isLocked && event.points !== undefined ? (
      <p className="shrink-0 text-2xl leading-none font-black text-accent tabular-nums">
        +{eventTotalPoints(event)}
        <span className="sr-only"> points</span>
      </p>
    ) : null;

  return (
    <>
      <div className="space-y-3">
        <div className="flex items-center gap-2.5">
          {hideIdentity ? (
            <h3 className="min-w-0 flex-1 text-base font-black text-text">
              {SESSION_LABELS[event.sessionType ?? ''] ??
                event.sessionType ??
                'Session result'}
            </h3>
          ) : (
            <>
              <PlayerMark event={event} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-base leading-snug">
                  <UserLink
                    username={event.username}
                    displayName={event.displayName}
                  />
                </p>
                {!grouped && event.raceName && (
                  <p className="text-sm text-text-muted">
                    {event.raceSlug ? (
                      <Link
                        to="/races/$raceSlug"
                        params={{ raceSlug: event.raceSlug }}
                        className="font-bold text-text hover:text-accent"
                      >
                        {event.raceName}
                      </Link>
                    ) : (
                      <span className="font-bold text-text">
                        {event.raceName}
                      </span>
                    )}
                    {' · '}
                    {SESSION_LABELS[event.sessionType ?? ''] ??
                      event.sessionType}
                  </p>
                )}
              </div>
            </>
          )}
          {h2hButton}
          {total}
        </div>

        {picks.length > 0 && (
          <ol className="grid w-full max-w-sm grid-cols-5 gap-1.5">
            {picks.map((pick) => (
              <li key={pick.predictedPosition}>
                <PickSlot
                  code={pick.code}
                  team={pick.team}
                  displayName={pick.displayName}
                  points={isLocked ? undefined : pick.points}
                  predictedPosition={pick.predictedPosition}
                  helmet
                />
              </li>
            ))}
          </ol>
        )}

        {isAmended && (
          <p className="text-sm text-text-muted">
            <span className="font-bold text-warning">
              Result changed
              {event.previousPoints !== undefined &&
                event.points !== undefined &&
                ` · Top 5 ${event.previousPoints} → ${formatPts(event.points)}`}
            </span>
            {event.amendmentNote && <> {event.amendmentNote}</>}
          </p>
        )}

        {!grouped && !hideIdentity && (
          <p className="text-sm text-text-muted">
            {isLocked ? 'Waiting for results · ' : null}
            <span suppressHydrationWarning>
              {formatRelativeTime(event.createdAt)}
            </span>
          </p>
        )}
      </div>

      {h2hOpen && event.raceId && event.sessionType && event.userId && (
        <H2HPicksDialog
          userId={event.userId}
          raceId={event.raceId}
          sessionType={
            event.sessionType as 'quali' | 'sprint_quali' | 'sprint' | 'race'
          }
          displayName={event.displayName ?? event.username ?? 'A player'}
          teamOrder={teamOrder}
          onClose={() => setH2hOpen(false)}
        />
      )}
    </>
  );
}
