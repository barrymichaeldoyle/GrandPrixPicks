import type { Id } from '@convex-generated/dataModel';
import {
  teamChoices,
  toggleTeamSelection,
} from '@grandprixpicks/shared/seasonPicksGrid';
import { useLayoutEffect, useRef, useState } from 'react';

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
      <ol
        ref={steps}
        className="mb-3 grid scroll-mt-4 grid-cols-[1.4fr_1fr] gap-2 text-xs min-[360px]:text-sm"
      >
        <li
          tabIndex={-1}
          aria-current={step === 'top5' ? 'step' : undefined}
          className="flex items-center gap-2 border-b-2 border-border pb-3 aria-[current=step]:border-accent"
        >
          <StepBadge step={1} done={step === 'teammates'} />
          <span
            className={
              step === 'top5' ? 'font-semibold text-text' : 'text-text-muted'
            }
          >
            {top5Title}
          </span>
        </li>
        <li
          tabIndex={-1}
          aria-current={step === 'teammates' ? 'step' : undefined}
          className="flex items-center gap-2 border-b-2 border-border pb-3 aria-[current=step]:border-accent"
        >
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

      <div className="sticky bottom-0 z-20 -mx-3 mt-3 border-t border-border bg-surface-sunken px-3 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:-bottom-5 sm:-mx-6 sm:px-6 sm:py-3">
        {failed ? (
          <p className="mb-2 text-sm text-error" role="alert">
            {errorMessage}
          </p>
        ) : null}

        {saveNote && step === 'teammates' ? (
          <p className="mb-2 text-right text-sm text-text-muted">{saveNote}</p>
        ) : null}

        <div className="flex flex-wrap items-center justify-end gap-1 sm:gap-2 [&_button]:min-h-11 [&_button]:px-2 sm:[&_button]:px-4">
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
              className="min-w-20 disabled:text-text-muted!"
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
    </div>
  );
}
