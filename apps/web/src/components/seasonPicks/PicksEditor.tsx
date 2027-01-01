import type { Id } from '@convex-generated/dataModel';
import {
  deriveTeamSelections,
  teamChoices,
} from '@grandprixpicks/shared/seasonPicksGrid';
import { useLayoutEffect, useRef, useState } from 'react';

import { Button } from '@/components/Button/Button';
import { H2HDuelPicker } from '@/components/H2HDuelPicker';
import { Top5Picker } from '@/components/PredictionForm/Top5Picker';
import { StepBadge } from '@/components/StepBadge';

import type { SeasonGrid, TeamChoice, TeamSelections } from './grid';
import { gridAsMatchups } from './grid';

/**
 * The two-step editor behind season picks and default picks: a Top 5, then
 * one driver per team. Built from the weekend pickers (`Top5Picker`,
 * `H2HDuelPicker`) so the three read the same: one team at a time, starting
 * with the teams the Top 5 does not already answer.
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
  const steps = useRef<HTMLOListElement>(null);
  const previousStep = useRef(step);
  useLayoutEffect(() => {
    if (previousStep.current === step) {
      return;
    }
    previousStep.current = step;
    const active = steps.current?.querySelector<HTMLElement>(
      '[aria-current="step"]',
    );
    active?.focus({ preventScroll: true });
    steps.current?.scrollIntoView?.({ block: 'start' });
  }, [step]);
  const [topFive, setTopFive] = useState(initialTopFive);
  const [tapped, setTapped] = useState<TeamSelections>({});
  // What the editor opened with. The props follow a live query, and a save
  // from another tab must not rewrite the picks on screen.
  const [opened] = useState({
    topFive: initialTopFive,
    selections: initialSelections,
  });
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);

  const matchups = gridAsMatchups(grid);
  const { selections, inferredTeams } = deriveTeamSelections<Id<'drivers'>>({
    matchups,
    topFive,
    tapped,
    saved: opened.selections,
    savedTopFive: opened.topFive,
  });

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
      <ol
        ref={steps}
        className="mb-3 grid scroll-mt-4 grid-cols-[1.4fr_1fr] gap-2 text-xs min-[360px]:text-sm"
      >
        <li
          tabIndex={-1}
          aria-current={step === 'top5' ? 'step' : undefined}
          className="flex items-center gap-2 border-b border-ink pb-3 aria-[current=step]:border-button-accent"
        >
          <StepBadge step={1} done={step === 'teammates'} />
          <span
            className={
              step === 'top5' ? 'font-black text-text' : 'text-text-muted'
            }
          >
            {top5Title}
          </span>
        </li>
        <li
          tabIndex={-1}
          aria-current={step === 'teammates' ? 'step' : undefined}
          className="flex items-center gap-2 border-b border-ink pb-3 aria-[current=step]:border-button-accent"
        >
          <StepBadge step={2} done={false} />
          <span
            className={
              step === 'teammates' ? 'font-black text-text' : 'text-text-muted'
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
        <H2HDuelPicker
          matchups={matchups}
          selections={selections}
          inferredMatchupIds={inferredTeams}
          topFivePositions={Object.fromEntries(
            topFive.map((driverId, index) => [driverId, index + 1]),
          )}
          onSelect={(team, driverId) =>
            setTapped((previous) => ({ ...previous, [team]: driverId }))
          }
        />
      )}

      <div className="sticky bottom-0 z-20 -mx-3 mt-3 border-t border-ink bg-page px-3 pt-3 pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:-bottom-5 sm:-mx-6 sm:px-6 sm:py-3">
        {failed ? (
          <p className="mb-2 text-sm text-error" role="alert">
            {errorMessage}
          </p>
        ) : null}

        {saveNote && step === 'teammates' ? (
          <p className="mb-2 text-right text-sm text-text-muted">{saveNote}</p>
        ) : null}

        <div className="flex items-center justify-end gap-2">
          <Button
            variant="text"
            size="sm"
            onClick={onCancel}
            disabled={saving}
            // The close button in the corner does the same job.
            className="mr-auto max-[359px]:hidden"
          >
            Cancel
          </Button>
          {step === 'top5' ? (
            <Button
              size="md"
              variant="primary"
              className="min-w-32"
              disabled={topFive.length !== 5}
              onClick={() => setStep('teammates')}
              data-testid={`${id}-next`}
            >
              {topFive.length === 5 ? 'Next' : `${5 - topFive.length} left`}
            </Button>
          ) : (
            <>
              <Button
                size="md"
                variant="secondary"
                className="max-sm:px-3!"
                onClick={() => setStep('top5')}
                disabled={saving}
              >
                Back
              </Button>
              <Button
                size="md"
                variant="primary"
                className="whitespace-nowrap max-sm:px-3! max-sm:text-base!"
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
    </div>
  );
}
