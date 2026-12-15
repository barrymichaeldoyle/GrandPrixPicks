import type { Id } from '@convex-generated/dataModel';
import {
  teamChoices,
  toggleTeamSelection,
} from '@grandprixpicks/shared/seasonPicksGrid';
import { useState } from 'react';

import { Button } from '@/components/Button/Button';
import { H2HMatchupGrid } from '@/components/H2HMatchupGrid';
import { Top5Picker } from '@/components/PredictionForm/Top5Picker';
import { StepBadge } from '@/components/StepBadge';

import type { SeasonGrid, TeamChoice, TeamSelections } from './grid';
import { gridAsMatchups } from './grid';

/**
 * The two-step editor behind season picks and default picks: a Top 5, then
 * one driver per team. Built from the weekend pickers (`Top5Picker`, the
 * duel grid) so the three read the same.
 *
 * Nothing is saved until the second step's button, because both mutations
 * take the whole set: a Top 5 alone is not a season pick.
 */
export function PicksEditor({
  id,
  grid,
  initialTopFive,
  initialSelections,
  top5Title,
  saveLabel,
  saveNote,
  errorMessage,
  onSave,
  onCancel,
}: {
  id: string;
  grid: SeasonGrid;
  initialTopFive: Id<'drivers'>[];
  initialSelections: TeamSelections;
  top5Title: string;
  saveLabel: string;
  /**
   * A line beside the save button. For a signed-out visitor, whose save asks
   * for an email before anything is kept.
   */
  saveNote?: string;
  /** Shown when `onSave` throws. */
  errorMessage: string;
  onSave: (topFive: Id<'drivers'>[], choices: TeamChoice[]) => Promise<void>;
  onCancel: () => void;
}) {
  const [step, setStep] = useState<'top5' | 'teammates'>('top5');
  const [topFive, setTopFive] = useState(initialTopFive);
  const [selections, setSelections] =
    useState<TeamSelections>(initialSelections);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);

  const matchups = gridAsMatchups(grid);

  async function save() {
    setSaving(true);
    setFailed(false);
    try {
      await onSave(topFive, teamChoices<Id<'drivers'>>(grid, selections));
    } catch {
      setFailed(true);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div data-testid={`${id}-editor`}>
      <ol className="mb-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
        <li className="flex items-center gap-2">
          <StepBadge step={1} done={step === 'teammates'} />
          <span
            className={
              step === 'top5' ? 'font-semibold text-text' : 'text-text-muted'
            }
          >
            {top5Title}
          </span>
        </li>
        <li className="flex items-center gap-2">
          <StepBadge step={2} done={false} />
          <span
            className={
              step === 'teammates'
                ? 'font-semibold text-text'
                : 'text-text-muted'
            }
          >
            Team-mates
          </span>
        </li>
      </ol>

      {step === 'top5' ? (
        <Top5Picker
          id={`${id}-top5`}
          drivers={grid.drivers}
          picks={topFive}
          onChange={setTopFive}
        />
      ) : (
        <>
          <p className="mb-3 text-sm text-text-muted">
            Who finishes ahead of their team-mate in the championship? You can
            leave a team out.
          </p>
          <H2HMatchupGrid
            matchups={matchups}
            selections={selections}
            onSelect={(team, driverId) =>
              // A second tap on the same driver leaves the team out.
              setSelections((previous) =>
                toggleTeamSelection(previous, team, driverId),
              )
            }
          />
        </>
      )}

      {failed ? (
        <p className="mt-3 text-sm text-error" role="alert">
          {errorMessage}
        </p>
      ) : null}

      {saveNote && step === 'teammates' ? (
        <p className="mt-3 text-right text-sm text-text-muted">{saveNote}</p>
      ) : null}

      <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
        <Button
          variant="text"
          size="sm"
          onClick={onCancel}
          disabled={saving}
          className="mr-auto"
        >
          Cancel
        </Button>
        {step === 'top5' ? (
          <Button
            size="sm"
            variant="primary"
            disabled={topFive.length !== 5}
            onClick={() => setStep('teammates')}
            data-testid={`${id}-next`}
          >
            {topFive.length === 5 ? 'Next' : `${5 - topFive.length} left`}
          </Button>
        ) : (
          <>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => setStep('top5')}
              disabled={saving}
            >
              Back
            </Button>
            <Button
              size="sm"
              variant="primary"
              onClick={() => void save()}
              disabled={saving}
              data-testid={`${id}-save`}
            >
              {saving ? 'Saving…' : saveLabel}
            </Button>
          </>
        )}
      </div>
    </div>
  );
}
