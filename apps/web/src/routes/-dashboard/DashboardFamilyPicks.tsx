import { api } from '@convex-generated/api';
import type { Doc, Id } from '@convex-generated/dataModel';
import type { FunctionReturnType } from 'convex/server';
import { withoutDefaultSessions } from '@grandprixpicks/shared/ownPicks';
import { ChevronLeft } from 'lucide-react';
import { Suspense, useState } from 'react';

import { Button } from '@/components/Button/Button';
import { H2HPickerSkeleton } from '@/components/H2HPickerSkeleton';
import { LazyH2HPredictionForm } from '@/components/LazyH2HPredictionForm';
import { PicksFocusOverlay } from '@/components/PicksFocusOverlay';
import { PicksFormActionRow } from '@/components/PicksSaveStatus';
import { PredictionForm } from '@/components/PredictionForm/PredictionForm';
import { useQuery } from '@/integrations/convex/query';
import { topFivePositions } from '@/lib/topFivePositions';

type CurrentWeekend = NonNullable<
  FunctionReturnType<typeof api.races.getCurrentWeekend>
>;

type FamilyPlayer = { _id: Id<'users'>; nickname: string };

/**
 * Picks for the viewer's family players (`docs/family-players.md`), one row
 * each, under the viewer's own picks card.
 *
 * A family player's picks always cascade: one Top 5 and one set of duels for
 * every session still open. Per-session edits stay with the account holder's
 * own card; a family player needs the simple path.
 */
export function DashboardFamilyPicks({
  weekend,
  drivers,
}: {
  weekend: CurrentWeekend;
  drivers: Doc<'drivers'>[];
}) {
  const players = useQuery(api.familyPlayers.myFamilyPlayers, {});
  if (!players || players.length === 0) {
    return null;
  }
  const isOpen = weekend.sessions.some((session) => !session.isLocked);

  return (
    <section
      aria-labelledby="dashboard-family-heading"
      data-testid="dashboard-family-picks"
      className="overflow-hidden border-y border-border/80 bg-surface max-md:-mx-4 md:rounded-sm md:border"
    >
      <h2
        id="dashboard-family-heading"
        className="px-4 pt-3 pb-1 text-xs font-medium text-accent"
      >
        Family picks
      </h2>
      <ul className="divide-y divide-border">
        {players.map((player) => (
          <FamilyPlayerPicksRow
            key={player._id}
            player={player}
            weekend={weekend}
            drivers={drivers}
            isOpen={isOpen}
          />
        ))}
      </ul>
    </section>
  );
}

function FamilyPlayerPicksRow({
  player,
  weekend,
  drivers,
  isOpen,
}: {
  player: FamilyPlayer;
  weekend: CurrentWeekend;
  drivers: Doc<'drivers'>[];
  isOpen: boolean;
}) {
  const raceId = weekend.race._id;
  const predictions = useQuery(api.predictions.myWeekendPredictions, {
    raceId,
    playerId: player._id,
  });
  const h2h = useQuery(api.h2h.myH2HPredictionsForRace, {
    raceId,
    playerId: player._id,
  });
  const [open, setOpen] = useState(false);

  const savedTop5 = firstTop5(
    withoutDefaultSessions(
      predictions?.predictions,
      predictions?.defaultSessions ?? [],
    ),
  );
  const savedH2H = firstH2H(h2h);
  const status =
    predictions === undefined
      ? null
      : savedTop5
        ? savedH2H
          ? 'Top 5 and team-mate picks saved'
          : 'Top 5 saved'
        : 'No picks yet';

  return (
    <li className="flex items-center justify-between gap-3 px-4 py-3">
      <div className="min-w-0">
        <p className="truncate font-medium text-text">{player.nickname}</p>
        {status ? <p className="text-sm text-text-muted">{status}</p> : null}
      </div>
      {isOpen && predictions !== undefined ? (
        <Button
          size="sm"
          variant={savedTop5 ? 'secondary' : 'primary'}
          onClick={() => setOpen(true)}
        >
          {savedTop5 ? 'Edit' : 'Pick'}
          <span className="sr-only"> for {player.nickname}</span>
        </Button>
      ) : null}
      {open ? (
        <FamilyPicker
          player={player}
          weekend={weekend}
          drivers={drivers}
          savedTop5={savedTop5}
          savedH2H={savedH2H}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </li>
  );
}

function FamilyPicker({
  player,
  weekend,
  drivers,
  savedTop5,
  savedH2H,
  onClose,
}: {
  player: FamilyPlayer;
  weekend: CurrentWeekend;
  drivers: Doc<'drivers'>[];
  savedTop5: Id<'drivers'>[] | null;
  savedH2H: Record<string, Id<'drivers'>> | null;
  onClose: () => void;
}) {
  const [step, setStep] = useState<'top5' | 'h2h'>('top5');
  const [topFivePicks, setTopFivePicks] = useState<Id<'drivers'>[]>(
    savedTop5 ?? [],
  );
  const matchups = useQuery(
    api.h2h.getMatchupsForSeason,
    step === 'h2h'
      ? { round: weekend.race.round, season: weekend.race.season }
      : 'skip',
  );

  return (
    <PicksFocusOverlay
      open
      onClose={onClose}
      title={
        step === 'h2h'
          ? `Team-mate picks for ${player.nickname}`
          : `Top 5 for ${player.nickname}`
      }
      subtitle={step === 'h2h' ? 'Step 2 of 2' : 'Step 1 of 2'}
    >
      <div className="pb-4 sm:pb-0">
        {step === 'h2h' ? (
          <button
            type="button"
            className="mb-4 -ml-1 inline-flex items-center gap-0.5 text-xs font-medium text-accent transition-colors hover:text-accent-hover"
            onClick={() => setStep('top5')}
          >
            <ChevronLeft className="size-3.5" aria-hidden />
            Back to the Top 5
          </button>
        ) : null}

        {step === 'top5' ? (
          <PredictionForm
            raceId={weekend.race._id}
            playerId={player._id}
            initialDrivers={drivers}
            hidePicksHeading
            inlineSaveStatus
            existingPicks={savedTop5 ?? undefined}
            enableNavigationBlocker={false}
            mobileActionFirst
            onPicksChange={setTopFivePicks}
            renderActionArea={({ complete, saveState, saveNow }) => (
              <PicksFormActionRow
                complete={complete}
                saveState={saveState}
                primaryLabel="Continue to team-mate picks"
                showSaveStatus={false}
                onPrimary={async () => {
                  await saveNow();
                  setStep('h2h');
                }}
              />
            )}
          />
        ) : matchups === undefined ? (
          <H2HPickerSkeleton variant="overlay" />
        ) : (
          <Suspense fallback={<H2HPickerSkeleton variant="overlay" />}>
            <LazyH2HPredictionForm
              raceId={weekend.race._id}
              playerId={player._id}
              matchups={matchups}
              existingPicks={savedH2H ?? undefined}
              topFivePositions={topFivePositions(topFivePicks)}
              onSuccess={onClose}
              onExitPrevious={() => setStep('top5')}
            />
          </Suspense>
        )}
      </div>
    </PicksFocusOverlay>
  );
}

function firstTop5(
  predictions: Partial<Record<string, Id<'drivers'>[] | null>>,
): Id<'drivers'>[] | null {
  for (const picks of Object.values(predictions)) {
    if (picks && picks.length === 5) {
      return picks;
    }
  }
  return null;
}

function firstH2H(
  bySession:
    | Record<string, Record<string, Id<'drivers'>> | null>
    | null
    | undefined,
): Record<string, Id<'drivers'>> | null {
  for (const picks of Object.values(bySession ?? {})) {
    if (picks && Object.keys(picks).length > 0) {
      return picks;
    }
  }
  return null;
}
