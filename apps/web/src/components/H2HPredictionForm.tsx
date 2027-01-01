import { api } from '@convex-generated/api';
import type { Id } from '@convex-generated/dataModel';
import {
  forFamilyPlayerDraft,
  getWebH2HDraftStorageKey,
  getWebTop5DraftStorageKey,
} from '@grandprixpicks/shared/picks';
import { useConvexAuth, useMutation } from 'convex/react';
import { Check, Save } from 'lucide-react';
import type { ComponentProps, ReactNode } from 'react';
import { useEffect, useEffectEvent, useRef } from 'react';

import { useAutoSaveOnFirstComplete } from '@/hooks/useAutoSaveOnFirstComplete';
import { useQuery } from '@/integrations/convex/query';
import { useClerkRuntimeControl } from '@/integrations/clerk/runtime-control';
import { captureAnalyticsEvent } from '@/lib/analytics';
import {
  analyticsEvents,
  analyticsFailureReason,
} from '@grandprixpicks/shared/analytics';
import { deriveH2HSelection } from '@/lib/h2hSelection';
import {
  clearPendingSubmit,
  clearPredictionDraft,
  setPendingSubmit,
} from '@/lib/predictionDrafts';
import { isSessionLocked } from '@/lib/raceSessions';
import { useNow } from '@/lib/testing/now';
import { toUserFacingMessage } from '@/lib/userFacingError';
import { useH2HDraft } from '@/hooks/useH2HDraft';
import { useSubmitLifecycle } from '@/hooks/useSubmitLifecycle';

import type { SessionType } from '@/lib/sessions';
import { Button } from './Button/Button';
import { DraftRestoredNotice } from './DraftRestoredNotice';
import { H2HDuelPicker } from './H2HDuelPicker';
import { H2HMatchupGrid, type H2HMatchup } from './H2HMatchupGrid';
import { SessionLockedNotice } from './SessionLockedNotice';

interface H2HPredictionFormProps {
  raceId: Id<'races'>;
  matchups: ComponentProps<typeof H2HMatchupGrid>['matchups'];
  /** If provided, only update this specific session. Otherwise cascade to all. */
  sessionType?: SessionType;
  /** Existing picks keyed by matchupId → predictedWinnerId. */
  existingPicks?: Record<string, Id<'drivers'>>;
  /** Called after a successful submit (e.g. to close an edit view). */
  onSuccess?: () => void;
  /** Emits whether the form currently has unsaved changes. */
  onDirtyChange?: (dirty: boolean) => void;
  analyticsSource?: 'landing' | 'writeup' | 'predictions_hub';
  /** Landing funnel attribution for manual entry versus the Top 5 handoff. */
  entryMethod?: 'manual' | 'top5_handoff';
  /** Called when the user explicitly asks to save this prediction card. */
  onSaveIntent?: () => void;
  /**
   * Takes over "Start over" for a parent that owns more than this form's draft
   * (the landing card resets both prediction steps, not just the H2H grid).
   */
  onStartOver?: () => void;
  /** Replaces the signed-out submit button after every duel is selected. */
  renderSaveWall?: (actions: { lockIn: () => void }) => ReactNode;
  /**
   * Rendered above the duels whenever {@link renderSaveWall} is showing. The
   * team-mate calls are the secondary half of a prediction card, so a parent
   * that owns the primary half (the landing card's Top 5) puts it here rather
   * than letting the duels lead.
   */
  renderCardIntro?: () => ReactNode;
  /** Moves restored-draft status into parent chrome such as a step header. */
  draftNoticeTarget?: HTMLElement | null;
  /** Emits duel progress so a parent funnel can label its own tab/step. */
  onSelectionProgress?: (selected: number, total: number) => void;
  /**
   * Top 5 slot (1-5) per driver. Shown on the matching duel card, and every
   * duel it answers starts out called (see `inferH2HPicks`).
   */
  topFivePositions?: Record<string, number | undefined>;
  /**
   * Leaves the duel sequence from battle one (e.g. back to Top 5). Wired to
   * the picker's Previous control when provided.
   */
  onExitPrevious?: () => void;
  /**
   * How the eleven battles are presented.
   *
   * `auto` steps through them one at a time for a first entry and shows the
   * full grid to someone editing a saved card. Pass `sequential` to keep the
   * one-duel-at-a-time picker regardless — the right call for a focus overlay,
   * where the grid's scan-and-compare advantage is worth nothing and its
   * height is the whole problem.
   */
  layout?: 'auto' | 'sequential';
  /**
   * How reopening one battle from a finished duel card is presented. Passed
   * straight through to {@link H2HDuelPicker}; see its prop for why.
   */
  collapsedEdit?: 'inline' | 'modal';
  /**
   * The form guide under the duel on screen (`H2HDuelFormGuide`), passed to
   * {@link H2HDuelPicker}. The grid has no room for one and does not take it.
   */
  renderInsight?: (matchup: H2HMatchup) => ReactNode;
  /** A family player the viewer manages. See `PredictionForm`'s prop. */
  playerId?: Id<'users'>;
}

/** Yield one tick so the final selection renders before its silent backup. */
const AUTO_SAVE_DELAY_MS = 0;

export function H2HPredictionForm({
  raceId,
  matchups,
  sessionType,
  existingPicks,
  onSuccess,
  onDirtyChange,
  analyticsSource,
  entryMethod,
  onSaveIntent,
  onStartOver,
  renderSaveWall,
  renderCardIntro,
  draftNoticeTarget,
  onSelectionProgress,
  topFivePositions,
  onExitPrevious,
  layout = 'auto',
  collapsedEdit = 'inline',
  renderInsight,
  playerId,
}: H2HPredictionFormProps) {
  const submitH2H = useMutation(api.h2h.submitH2HPredictions);
  const race = useQuery(api.races.getRace, { raceId });
  const sessionLockedWhileOpen = isSessionLocked(race, sessionType, useNow());
  const draftKey = forFamilyPlayerDraft(
    getWebH2HDraftStorageKey(raceId, sessionType),
    playerId,
  );
  const { isAuthenticated } = useConvexAuth();
  const clerkRuntime = useClerkRuntimeControl();
  const firstSelectionCapturedRef = useRef(false);
  const completedCapturedRef = useRef(false);
  const sequenceStartedAtRef = useRef<number | null>(null);

  /**
   * The calls this form is answerable for: saved picks plus anything tapped.
   * Duels the Top 5 answers are layered underneath at render rather than
   * copied in here, so they keep following the Top 5 until the player taps
   * one, and a draft only ever holds what the player actually chose.
   */
  const {
    explicitPicks,
    setExplicitPicks,
    restoredDraftAt,
    setRestoredDraftAt,
    hasHydratedDraft,
    persistedSignature,
    setPersistedSignature,
  } = useH2HDraft({ draftKey, existingPicks });
  const reportDirtyChange = useEffectEvent((dirty: boolean) =>
    onDirtyChange?.(dirty),
  );
  const reportSelectionProgress = useEffectEvent(
    (selected: number, total: number) => onSelectionProgress?.(selected, total),
  );

  const {
    selections,
    inferredMatchupIds,
    inferredCount,
    totalMatchups,
    selectedCount,
    allSelected,
    selectionsSignature,
    isFirstEntry,
    hasPlayerChanges,
    isUnchangedFromSaved,
  } = deriveH2HSelection({
    matchups,
    explicitPicks,
    topFivePositions,
    existingPicks,
    persistedSignature,
  });

  const submission = useSubmitLifecycle({
    draftKey,
    isAuthenticated,
    hasHydratedDraft,
    canSubmit: allSelected && !sessionLockedWhileOpen,
    submitAfterSignIn: () => void handleSubmit({ afterSignIn: true }),
    // A Top 5 still waiting on the same sign-in has to reach the server
    // first, and this form is in no position to send it. The ordering bug
    // actually observed was in the drain (`PendingPickSubmitter`), and is
    // fixed there; this is the other half of the same invariant. Wherever this
    // form *is* mounted when auth lands (the race page, where it survives the
    // transition) it would otherwise fire on its own and beat the ordered
    // drain to the server.
    waitForPendingDraftKey: forFamilyPlayerDraft(
      getWebTop5DraftStorageKey(raceId, sessionType),
      playerId,
    ),
    authCompletedEvent:
      analyticsSource === 'landing'
        ? {
            source: analyticsSource,
            prediction_type: 'h2h',
            race_id: raceId,
            session_type: sessionType ?? 'cascade',
          }
        : null,
  });
  const { isSubmitting, submitStatus, errorMessage } = submission;

  // Kept apart from `isFirstEntry` on purpose. That flag still means "nothing
  // is saved yet", which is what decides auto-save and confetti; this one only
  // decides what the picker looks like, so a caller can ask for the duel
  // sequence without claiming the card is empty.
  const useDuelSequence = isFirstEntry || layout === 'sequential';

  // First-time picks save themselves as the last matchup is tapped — users
  // kept completing the grid and forgetting the Save button. Edits stay manual.
  const { markInteraction, pending: autoSavePending } =
    useAutoSaveOnFirstComplete({
      enabled:
        isFirstEntry &&
        // Signed-out players explicitly choose when to save and create an
        // account; completing the grid must never open auth by surprise.
        submission.autoSaveAllowed &&
        !sessionLockedWhileOpen &&
        totalMatchups > 0,
      complete: allSelected,
      picksSignature: selectionsSignature,
      delayMs: AUTO_SAVE_DELAY_MS,
      save: () => void handleSubmit({ autoSaved: true }),
    });

  function toggleSelection(
    matchupId: Id<'h2hMatchups'>,
    driverId: Id<'drivers'>,
  ) {
    markInteraction();
    const changedPick = selections[matchupId] !== undefined;
    const wasInferred = inferredMatchupIds.has(matchupId);
    const next = {
      ...selections,
      [matchupId]: driverId,
    };
    const nextCount = matchups.filter(
      (candidate) => next[candidate._id] !== undefined,
    ).length;
    const matchupIndex = matchups.findIndex(
      (matchup) => matchup._id === matchupId,
    );
    const matchup = matchups[matchupIndex];

    if (!firstSelectionCapturedRef.current) {
      firstSelectionCapturedRef.current = true;
      sequenceStartedAtRef.current = Date.now();
      captureAnalyticsEvent('h2h_sequence_started', {
        race_id: raceId,
        session_type: sessionType ?? 'cascade',
        matchup_count: totalMatchups,
        inferred_count: inferredCount,
        source: analyticsSource,
        entry_method: entryMethod,
      });
      if (analyticsSource === 'landing') {
        captureAnalyticsEvent('landing_first_h2h_pick_added', {
          source: analyticsSource,
          race_id: raceId,
          entry_method: entryMethod,
        });
      }
    }

    captureAnalyticsEvent('h2h_duel_selected', {
      race_id: raceId,
      session_type: sessionType ?? 'cascade',
      matchup_position: matchupIndex + 1,
      matchup_count: totalMatchups,
      selected_count: nextCount,
      team: matchup?.team,
      changed_pick: changedPick,
      was_inferred: wasInferred,
      source: analyticsSource,
      entry_method: entryMethod,
    });

    // The hedge rate: how often a player backs the team-mate their own Top 5
    // ranked lower. Tapping the inferred driver again is a confirmation, not
    // a hedge, so it is not counted.
    if (wasInferred && selections[matchupId] !== driverId) {
      captureAnalyticsEvent('h2h_inferred_pick_changed', {
        race_id: raceId,
        session_type: sessionType ?? 'cascade',
        team: matchup?.team,
        source: analyticsSource,
        entry_method: entryMethod,
      });
    }

    if (nextCount === totalMatchups && !completedCapturedRef.current) {
      completedCapturedRef.current = true;
      const durationMs = sequenceStartedAtRef.current
        ? Date.now() - sequenceStartedAtRef.current
        : null;
      captureAnalyticsEvent('h2h_sequence_completed', {
        race_id: raceId,
        session_type: sessionType ?? 'cascade',
        matchup_count: totalMatchups,
        inferred_count: inferredMatchupIds.size - (wasInferred ? 1 : 0),
        duration_ms: durationMs,
        source: analyticsSource,
        entry_method: entryMethod,
      });
      if (analyticsSource === 'landing') {
        captureAnalyticsEvent('landing_h2h_completed', {
          source: analyticsSource,
          race_id: raceId,
          matchup_count: totalMatchups,
          duration_ms: durationMs,
          entry_method: entryMethod,
        });
      }
      if (
        isFirstEntry &&
        import.meta.env.MODE !== 'test' &&
        (typeof window.matchMedia !== 'function' ||
          !window.matchMedia('(prefers-reduced-motion: reduce)').matches)
      ) {
        void import('canvas-confetti').then(({ default: confetti }) => {
          confetti({
            particleCount: 48,
            spread: 55,
            origin: { y: 0.68 },
            scalar: 0.8,
          });
        });
      }
    }

    setExplicitPicks({ ...explicitPicks, [matchupId]: driverId });
    submission.markEdited();
  }

  async function handleSubmit(options?: {
    autoSaved?: boolean;
    afterSignIn?: boolean;
  }) {
    if (!allSelected || isSubmitting) {
      return;
    }

    const isSilentBackup = Boolean(options?.autoSaved);
    if (!isSilentBackup) {
      submission.startSubmit();
    }

    try {
      const picks = Object.entries(selections).map(
        ([matchupId, predictedWinnerId]) => ({
          matchupId: matchupId as Id<'h2hMatchups'>,
          predictedWinnerId,
        }),
      );
      await submitH2H({ raceId, picks, sessionType, playerId });
      captureAnalyticsEvent(analyticsEvents.predictionSaved, {
        prediction_type: 'h2h',
        scope: sessionType ? 'session' : 'cascade',
        race_id: raceId,
        session_type: sessionType ?? 'cascade',
        is_edit: Boolean(
          existingPicks && Object.keys(existingPicks).length > 0,
        ),
        restored_draft: Boolean(restoredDraftAt),
        matchup_count: totalMatchups,
        inferred_count: inferredCount,
        auto_saved: Boolean(options?.autoSaved),
        after_sign_in: Boolean(options?.afterSignIn),
        source: analyticsSource,
      });
      if (analyticsSource === 'landing') {
        captureAnalyticsEvent('landing_prediction_saved', {
          source: analyticsSource,
          prediction_type: 'h2h',
          race_id: raceId,
          session_type: sessionType ?? 'cascade',
          after_sign_in: Boolean(options?.afterSignIn),
        });
      }
      // Everything just saved is the player's card now, inferred or not: the
      // server keeps it in step with later Top 5 edits from here on.
      setExplicitPicks(selections);
      setPersistedSignature(selectionsSignature);
      clearPredictionDraft(draftKey);
      clearPendingSubmit(draftKey);
      setRestoredDraftAt(null);
      submission.succeed();

      if (!isSilentBackup) {
        void import('canvas-confetti').then(({ default: confetti }) => {
          confetti({
            particleCount: 80,
            spread: 60,
            origin: { y: 0.7 },
          });
        });
        onSuccess?.();
      }
    } catch (error) {
      captureAnalyticsEvent(analyticsEvents.predictionSaveFailed, {
        prediction_type: 'h2h',
        scope: sessionType ? 'session' : 'cascade',
        reason: analyticsFailureReason(error),
        race_id: raceId,
        session_type: sessionType ?? 'cascade',
        is_edit: Boolean(
          existingPicks && Object.keys(existingPicks).length > 0,
        ),
        restored_draft: Boolean(restoredDraftAt),
        matchup_count: totalMatchups,
        source: analyticsSource,
      });
      // Auto-save hides the submit bar; an error has to put it back so the
      // player can retry instead of staring at a finished card that never
      // landed.
      submission.fail(
        error instanceof Error
          ? toUserFacingMessage(
              error,
              'Your team-mate picks weren’t saved. Try again.',
            )
          : 'Your team-mate picks weren’t saved. Try again.',
      );
    } finally {
      if (!isSilentBackup) {
        submission.finishSubmit();
      }
    }
  }

  function requestSubmit() {
    if (!allSelected || isSubmitting) {
      return;
    }
    onSaveIntent?.();
    if (!isAuthenticated) {
      setPendingSubmit(draftKey, analyticsSource);
      captureAnalyticsEvent('h2h_prediction_signin_prompted', {
        race_id: raceId,
        session_type: sessionType ?? 'cascade',
        matchup_count: totalMatchups,
      });
      if (analyticsSource === 'landing') {
        captureAnalyticsEvent('landing_auth_started', {
          source: analyticsSource,
          prediction_type: 'h2h',
          race_id: raceId,
          session_type: sessionType ?? 'cascade',
        });
      }
      clerkRuntime.requestPickSaveSignIn();
      return;
    }
    void handleSubmit();
  }

  // Nothing left to save once the session has locked, so the parent closes
  // without asking.
  const hasSavableChanges = hasPlayerChanges && !sessionLockedWhileOpen;
  // Effect Events read current callbacks without notifying again just because
  // a parent supplied a new inline function.
  useEffect(() => {
    reportDirtyChange(hasSavableChanges);
  }, [hasSavableChanges]);

  useEffect(() => {
    reportSelectionProgress(selectedCount, totalMatchups);
  }, [selectedCount, totalMatchups]);

  const submitButtonProps = {
    variant: 'primary' as const,
    loading: isSubmitting,
    saved: isUnchangedFromSaved,
    disabled: !allSelected || isSubmitting || isUnchangedFromSaved,
    onClick: requestSubmit,
    leftIcon: isUnchangedFromSaved ? Check : Save,
    children: isUnchangedFromSaved
      ? 'Saved'
      : !isAuthenticated
        ? 'Save picks'
        : existingPicks && Object.keys(existingPicks).length > 0
          ? 'Save changes'
          : 'Save picks',
  };

  // Both are in the DOM at once, hidden by breakpoint rather than unmounted,
  // so they cannot share a testid: a selector for it matched two nodes and the
  // hidden one could win. `h2h-submit-button` stays the name of whichever is
  // the visible save control on the current viewport.
  const desktopSubmitButton = (
    <Button
      {...submitButtonProps}
      size="lg"
      className="w-100 max-w-full"
      data-testid="h2h-submit-button-desktop"
    />
  );

  const mobileSubmitButton = (
    <Button
      {...submitButtonProps}
      size="lg"
      className="w-full"
      data-testid="h2h-submit-button"
    />
  );
  const showCustomSaveWall = Boolean(
    !isAuthenticated && allSelected && renderSaveWall,
  );

  function handleDiscardDraft() {
    captureAnalyticsEvent('h2h_prediction_draft_discarded', {
      race_id: raceId,
      session_type: sessionType ?? 'cascade',
      matchup_count: totalMatchups,
    });
    setExplicitPicks(existingPicks ?? {});
    submission.reset();
    setRestoredDraftAt(null);
    clearPredictionDraft(draftKey);
    clearPendingSubmit(draftKey);
    // The parent may own a wider reset (and may remount this form to do it),
    // so this runs after the local clear rather than instead of it.
    onStartOver?.();
  }

  if (sessionLockedWhileOpen) {
    // A save already on its way may still have beaten the lock.
    return (
      <SessionLockedNotice lostChanges={hasPlayerChanges && !isSubmitting} />
    );
  }

  return (
    <>
      {restoredDraftAt ? (
        <DraftRestoredNotice
          target={draftNoticeTarget}
          savedAt={restoredDraftAt}
          onDiscard={handleDiscardDraft}
        />
      ) : null}
      {showCustomSaveWall ? renderCardIntro?.() : null}
      {/* One duel at a time is the right way to *make* eleven calls, and the
          picker keeps the card afterwards: completed, it folds down to its own
          strip, which is eleven codes on one line instead of the twenty-two
          names the full grid spreads over a screen. The grid is for someone
          coming back to edit a saved card, where scanning beats stepping. */}
      {useDuelSequence ? (
        <H2HDuelPicker
          matchups={matchups}
          selections={selections}
          onSelect={toggleSelection}
          draftHydrated={hasHydratedDraft}
          topFivePositions={topFivePositions}
          inferredMatchupIds={inferredMatchupIds}
          onExitPrevious={onExitPrevious}
          collapsedEdit={collapsedEdit}
          sessionType={sessionType}
          renderInsight={renderInsight}
        />
      ) : (
        <H2HMatchupGrid
          matchups={matchups}
          selections={selections}
          mode="interactive"
          onSelect={toggleSelection}
          actionCard={
            <div className="hidden items-stretch sm:flex">
              <div className="flex w-full items-center justify-center p-3">
                {desktopSubmitButton}
              </div>
            </div>
          }
        />
      )}

      {showCustomSaveWall ? renderSaveWall?.({ lockIn: requestSubmit }) : null}

      {/* First-entry auto-save is the save. Mounting a sticky save button the
          moment the last duel is tapped sat it on top of the picker chrome
          while the write was already in flight.
          Keep the bar for signed-out players (they still have to ask), for
          edits, and as the fallback if that silent write fails. */}
      {!showCustomSaveWall &&
      (!useDuelSequence || allSelected) &&
      !(
        useDuelSequence &&
        isFirstEntry &&
        isAuthenticated &&
        submitStatus !== 'error' &&
        autoSavePending
      ) ? (
        <div className="sticky bottom-0 z-10 -mx-3 border-t border-ink bg-page px-3 pt-3 pb-[max(0.5rem,env(safe-area-inset-bottom,0px))] sm:static sm:z-auto sm:mx-0 sm:border-t-0 sm:bg-transparent sm:p-0 sm:pb-0">
          <div className="flex flex-col items-stretch gap-1.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-center sm:gap-x-3">
            <span className="min-h-5 text-center text-sm text-text-muted sm:w-auto">
              {allSelected ? '' : `${totalMatchups - selectedCount} left`}
            </span>

            <>
              <div className="sm:hidden">{mobileSubmitButton}</div>
              {useDuelSequence ? (
                <div className="hidden sm:block">{desktopSubmitButton}</div>
              ) : null}
            </>

            {submitStatus === 'success' && (
              <span
                className="text-sm text-success"
                aria-live="polite"
                data-testid="h2h-submit-success"
              >
                Picks saved
              </span>
            )}

            {submitStatus === 'error' && (
              <span role="alert" className="text-sm text-error">
                {errorMessage}
              </span>
            )}
          </div>
        </div>
      ) : null}
    </>
  );
}
