import { api } from '@convex-generated/api';
import type { Id } from '@convex-generated/dataModel';
import {
  currentPairings,
  teamStandingsIndex,
} from '@grandprixpicks/shared/teams';
import { useQuery } from '@/integrations/convex/query';
import { createPortal } from 'react-dom';
import { Check, X } from 'lucide-react';
import type { ReactNode } from 'react';

import { useModalDialog } from '@/hooks/useModalDialog';
import { displayTeamName } from '@/lib/display';

import { Button } from '../Button/Button';
import { CodePlate } from '../night/CodePlate';

/**
 * The duels to draw while the picks are in flight.
 *
 * The current pairings only: the season's list also holds the pairings that
 * mid-season driver changes have retired, and including those would draw a
 * team twice.
 *
 * `teamOrder` is this season's constructors table, which is what the server
 * sorts the real rows by. Without it the rows fall back to last season's final
 * order, and the difference between the two is exactly the reshuffle a reader
 * used to see the moment their picks landed: on a phone, where all eleven rows
 * are on screen at once, a couple of teams swapping places reads as the list
 * being rebuilt underneath them.
 */
export function loadingRowsFor(teamOrder: readonly string[] | undefined) {
  const liveIndex = new Map(teamOrder?.map((team, index) => [team, index]));
  // A team the live order does not mention sorts after every one it does,
  // rather than at the top: `?? -1` would put an unknown team ahead of the
  // championship leader.
  function rank(team: string): number {
    return liveIndex.get(team) ?? liveIndex.size;
  }

  return [...currentPairings()].sort(
    (a, b) =>
      rank(a.team) - rank(b.team) ||
      teamStandingsIndex(a.team) - teamStandingsIndex(b.team) ||
      a.team.localeCompare(b.team),
  );
}

/** One duel: both codes in their team's colour, the one not picked dimmed. */
function DuelRow({
  team,
  first,
  second,
  picked,
  outcome,
}: {
  team: string;
  first: { code: string; team?: string | null; displayName?: string };
  second: { code: string; team?: string | null; displayName?: string };
  /** Which of the two was backed. Neither while the picks load. */
  picked?: 'first' | 'second';
  outcome?: ReactNode;
}) {
  return (
    <div className="flex h-11 items-center gap-2 px-4">
      <span className="min-w-0 flex-1 truncate text-sm font-bold text-text-soft">
        {displayTeamName(team)}
      </span>
      {[first, second].map((driver, index) => {
        const isPicked = picked === (index === 0 ? 'first' : 'second');
        return (
          <span
            key={driver.code}
            title={driver.displayName}
            className={`inline-flex shrink-0 ${isPicked ? '' : 'opacity-35'}`}
          >
            <CodePlate code={driver.code} team={driver.team ?? team} />
            {isPicked ? <span className="sr-only"> picked</span> : null}
          </span>
        );
      })}
      <span className="flex w-6 shrink-0 items-center justify-end">
        {outcome}
      </span>
    </div>
  );
}

export function H2HPicksDialog({
  userId,
  raceId,
  sessionType,
  displayName,
  teamOrder,
  onClose,
}: {
  userId: Id<'users'>;
  raceId: Id<'races'>;
  sessionType: 'quali' | 'sprint_quali' | 'sprint' | 'race';
  displayName: string;
  /**
   * This season's constructors order, for the loading rows. Comes from the row
   * that opened the dialog, which has been subscribed to it since the feed
   * rendered; asking for it here would arrive no sooner than the picks it is
   * meant to precede.
   */
  teamOrder?: readonly string[];
  onClose: () => void;
}) {
  const panelRef = useModalDialog<HTMLDivElement>({ onClose });
  const picks = useQuery(api.h2h.getH2HPicksForFeedItem, {
    userId,
    raceId,
    sessionType,
  });

  // The server sorts these by the live constructors table now, so re-sorting
  // here on last season's order would quietly undo it. It used to be needed:
  // the query returned rows in whatever order the player's predictions were
  // written, which differs between players.
  const rows = picks;

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/75"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="h2h-picks-dialog-title"
        tabIndex={-1}
        className="night-panel mx-4 max-h-[calc(100dvh-2rem)] w-full max-w-sm overflow-y-auto outline-none"
      >
        <div className="flex items-start justify-between gap-3 border-b border-ink px-4 py-3">
          <div className="min-w-0">
            <h3
              id="h2h-picks-dialog-title"
              className="text-2xl leading-tight font-black"
            >
              Team-mate picks
            </h3>
            <p className="truncate font-bold text-text-soft">{displayName}</p>
          </div>
          <Button
            size="sm"
            variant="secondary"
            leftIcon={X}
            onClick={onClose}
            aria-label="Close"
          />
        </div>

        {/* Rows */}
        <div className="py-1">
          {rows === undefined ? (
            // The finished row, dimmed. Teams, duels and the drivers in them
            // are all fixed for the season, so the only thing actually being
            // waited on is the outcome — which is the only thing that pulses.
            // Nothing here is a different shape from the loaded row, so
            // nothing reflows when it arrives.
            loadingRowsFor(teamOrder).map((duel) => (
              <DuelRow
                // Keyed on the pairing, not the team: a round-scoped line-up
                // change can put two pairings under one team name.
                key={`${duel.team}-${duel.driver1Code}-${duel.driver2Code}`}
                team={duel.team}
                first={{ code: duel.driver1Code }}
                second={{ code: duel.driver2Code }}
                outcome={
                  <span className="size-5 animate-pulse rounded-full bg-row-hover" />
                }
              />
            ))
          ) : !rows || rows.length === 0 ? (
            <p className="px-4 py-3 text-text-muted">
              No team-mate picks for this session.
            </p>
          ) : (
            rows.map((pick) => (
              <DuelRow
                key={pick.matchupId}
                team={pick.team}
                first={{
                  code: pick.driver1.code,
                  team: pick.driver1.team,
                  displayName: pick.driver1.displayName,
                }}
                second={{
                  code: pick.driver2.code,
                  team: pick.driver2.team,
                  displayName: pick.driver2.displayName,
                }}
                picked={
                  pick.predictedWinnerId === pick.driver1._id
                    ? 'first'
                    : 'second'
                }
                outcome={
                  !pick.hasResult ? null : pick.correct ? (
                    <Check
                      className="size-6 text-success"
                      strokeWidth={4}
                      role="img"
                      aria-label="Right"
                    />
                  ) : (
                    <X
                      className="size-6 text-error"
                      strokeWidth={4}
                      role="img"
                      aria-label="Wrong"
                    />
                  )
                }
              />
            ))
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
