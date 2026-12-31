import { useReducedMotion } from 'framer-motion';
import { ArrowLeft, Check } from 'lucide-react';
import { type ReactNode, useEffect, useRef, useState } from 'react';

import { displayTeamName } from '@/lib/display';
import { tapHaptic } from '@/lib/haptics';
import type { SessionType } from '@/lib/sessions';
import { SESSION_LABELS } from '@/lib/sessions';

import { Button } from './Button/Button';
import { FALLBACK_TEAM_COLOR, TEAM_COLORS } from './DriverBadge';
import type { H2HDriver, H2HMatchup } from './H2HMatchupGrid';
import { H2HPicksBar } from './H2HPicksBar';
import { DUEL_CONFIRM_HOLD_MS, H2HDuelQuestion } from './H2HDuelQuestion';
import { PicksFocusOverlay } from './PicksFocusOverlay';

/**
 * How long the answered duel stays on screen before the next one: long enough
 * to see the winner grow, short enough that eleven battles keep a rhythm.
 */
const ADVANCE_DELAY_MS = 420;

export function H2HDuelPicker({
  matchups,
  selections,
  onSelect,
  draftHydrated = true,
  topFivePositions,
  inferredMatchupIds,
  onExitPrevious,
  collapsedEdit = 'inline',
  sessionType,
  renderInsight,
}: {
  matchups: H2HMatchup[];
  /** The form guide for the battle on screen; see `H2HDuelQuestion`. */
  renderInsight?: (matchup: H2HMatchup) => ReactNode;
  selections: Record<string, H2HDriver['_id'] | undefined>;
  onSelect: (matchupId: H2HMatchup['_id'], driverId: H2HDriver['_id']) => void;
  /**
   * Whether the parent has finished restoring any device draft. The picker
   * catches up to that restored progress exactly once; after that the player
   * owns which battle is on screen.
   */
  draftHydrated?: boolean;
  /** Top 5 slot (1-5) per driver, so a duel can show what you already called. */
  topFivePositions?: Record<string, number | undefined>;
  /**
   * Duels currently answered by the Top 5 rather than by a tap. The sequence
   * steps over them (the player has already made that call upstairs) and the
   * strip marks them, so they can still be opened and changed.
   */
  inferredMatchupIds?: ReadonlySet<string>;
  /**
   * When on the first battle, Previous can leave the duel sequence (e.g. back
   * to Top 5 in a two-step funnel). Without this, Previous stays disabled.
   */
  onExitPrevious?: () => void;
  /**
   * How reopening one battle from a *finished* card is presented.
   *
   * `inline` reopens the duel under the strip, which grows the card and pushes
   * everything below it (including the submit button) down the page. That is
   * fine mid-sequence, where the card is the only thing on screen, but on a
   * completed prediction card it shoves content around under the reader's
   * thumb. `modal` puts that one battle in the same focused takeover a
   * signed-in player gets from their dashboard, so the card underneath stays
   * exactly where it was. Mid-sequence presentation is unaffected either way.
   */
  collapsedEdit?: 'inline' | 'modal';
  /** Names the session in the takeover subtitle, so an edit says what it edits. */
  sessionType?: SessionType;
}) {
  const reduceMotion = useReducedMotion();
  const firstOpenIndex = (() => {
    const index = matchups.findIndex((matchup) => !selections[matchup._id]);
    return index === -1 ? Math.max(0, matchups.length - 1) : index;
  })();
  const [activeIndex, setActiveIndex] = useState(firstOpenIndex);
  /**
   * Whether a completed card is open on a single battle for editing.
   *
   * Once all eleven are called there is nothing left to ask, so the duel card
   * folds away and the strip alone is the prediction card: eleven codes, one
   * line, readable at a glance instead of a wall of twenty-two names. Tapping a
   * cell brings that one battle back; answering it folds the card away again.
   */
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  /** Confirms the answer during the hold before the takeover closes. */
  const [justSaved, setJustSaved] = useState(false);
  const timerRef = useRef<number | null>(null);
  const syncedToDraftRef = useRef(false);
  const duelCardRef = useRef<HTMLDivElement>(null);
  const shouldFocusDuelRef = useRef(false);
  /**
   * Set by the pick that answers the last open duel. The finished card has no
   * duel button to move to, and the button just pressed unmounts, so focus fell
   * to <body>. It lands on the "All team-mate picks made" line instead, which
   * is the first thing on the finished card.
   */
  const shouldFocusFinishedRef = useRef(false);
  const progressRef = useRef<HTMLParagraphElement>(null);

  const selectedCount = matchups.filter(
    (matchup) => selections[matchup._id] !== undefined,
  ).length;
  const previousSelectedCountRef = useRef(selectedCount);
  const complete = matchups.length > 0 && selectedCount === matchups.length;
  const matchup = matchups[activeIndex];
  function isInferred(index: number) {
    return inferredMatchupIds?.has(matchups[index]?._id) ?? false;
  }
  /**
   * The battles this sequence actually asks. Counting the ones the Top 5
   * already answered made the label skip ("2 of 11", then "5 of 11") as the
   * sequence stepped over them.
   */
  const askedIndexes = matchups
    .map((_, index) => index)
    .filter((index) => !isInferred(index));
  const askedPosition = askedIndexes.indexOf(activeIndex);
  const inferredCount = matchups.length - askedIndexes.length;
  const previousAskedIndex = [...askedIndexes]
    .reverse()
    .find((index) => index < activeIndex);

  useEffect(
    () => () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    },
    [],
  );

  // Drafts hydrate after the form's first render, so a 5/11 or 11/11 draft
  // would otherwise sit stranded on battle one. This catches up once and then
  // gets out of the way: it used to re-run on every index change, which meant
  // Previous bounced straight back to the furthest open battle and nobody
  // could look at a call they had already made.
  useEffect(() => {
    if (!draftHydrated || syncedToDraftRef.current || matchups.length === 0) {
      return;
    }
    syncedToDraftRef.current = true;
    setActiveIndex(firstOpenIndex);
  }, [draftHydrated, firstOpenIndex, matchups.length]);

  // Discarding a restored draft empties the grid, so start the sequence over.
  useEffect(() => {
    if (previousSelectedCountRef.current > 0 && selectedCount === 0) {
      setActiveIndex(0);
    }
    previousSelectedCountRef.current = selectedCount;
  }, [selectedCount]);

  function cancelPendingAdvance() {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }

  /** Deliberate navigation always wins over a queued auto-advance. */
  function goTo(index: number) {
    cancelPendingAdvance();
    const next = Math.min(Math.max(index, 0), matchups.length - 1);
    setActiveIndex(next);
    setEditingIndex(next);
    setJustSaved(false);
  }

  function goToNextOpenMatchup(selectedMatchupId: H2HMatchup['_id']) {
    const nextAfterCurrent = matchups.findIndex(
      (candidate, index) =>
        index > activeIndex &&
        candidate._id !== selectedMatchupId &&
        selections[candidate._id] === undefined,
    );
    const nextAnywhere = matchups.findIndex(
      (candidate) =>
        candidate._id !== selectedMatchupId &&
        selections[candidate._id] === undefined,
    );
    const nextIndex =
      nextAfterCurrent !== -1
        ? nextAfterCurrent
        : nextAnywhere !== -1
          ? nextAnywhere
          : Math.min(activeIndex + 1, matchups.length - 1);

    // Only ask for focus when the index actually moves. setActiveIndex with
    // the value it already has bails out of the render, so the flag would
    // survive to be consumed by a later render nobody asked for. The equal
    // case is the clamp on the last duel, which goes finished and skips the
    // focus move regardless.
    if (nextIndex !== activeIndex) {
      shouldFocusDuelRef.current = true;
    }
    setActiveIndex(nextIndex);
  }

  function focusActiveDuel() {
    window.requestAnimationFrame(() => {
      duelCardRef.current
        ?.querySelector<HTMLButtonElement>('button[aria-pressed]')
        ?.focus({ preventScroll: true });
    });
  }

  useEffect(() => {
    if (!shouldFocusDuelRef.current) {
      return;
    }
    // Consume the request either way. A finished card has no duel to focus,
    // and leaving the flag set would fire this move later, on a render the
    // user never asked to be pulled into.
    shouldFocusDuelRef.current = false;
    const finishedCard =
      (complete && editingIndex === null) ||
      (collapsedEdit === 'modal' && complete && editingIndex !== null);
    if (finishedCard) {
      return;
    }
    focusActiveDuel();
  }, [activeIndex, collapsedEdit, complete, editingIndex]);

  useEffect(() => {
    if (!shouldFocusFinishedRef.current || !complete || editingIndex !== null) {
      return;
    }
    shouldFocusFinishedRef.current = false;
    progressRef.current?.focus({ preventScroll: true });
  }, [complete, editingIndex]);

  function pick(driverId: H2HDriver['_id']) {
    if (!matchup) {
      return;
    }
    // The advance window used to disable both drivers, so a fast tapper (or
    // anyone changing their mind inside 280ms) had the tap swallowed with no
    // feedback at all. Re-picking now just re-arms the advance.
    onSelect(matchup._id, driverId);
    tapHaptic();

    cancelPendingAdvance();
    // Changing a call on a finished card has nowhere to advance to, so the
    // same beat that would move to the next battle folds this one away.
    const answered = matchups.every(
      (candidate) =>
        candidate._id === matchup._id ||
        selections[candidate._id] !== undefined,
    );
    setJustSaved(answered);
    if (
      answered &&
      !modalEdit &&
      duelCardRef.current?.contains(document.activeElement)
    ) {
      shouldFocusFinishedRef.current = true;
    }
    timerRef.current = window.setTimeout(
      () =>
        answered ? setEditingIndex(null) : goToNextOpenMatchup(matchup._id),
      // A takeover closing is a bigger event than a card advancing, and it is
      // the only one that has to show its own answer before it goes: the
      // sequence hands you the next battle, the takeover hands you nothing.
      reduceMotion ? 0 : modalEdit ? DUEL_CONFIRM_HOLD_MS : ADVANCE_DELAY_MS,
    );
  }

  if (!matchup) {
    return null;
  }

  const teamColor = TEAM_COLORS[matchup.team] ?? FALLBACK_TEAM_COLOR;

  const collapsed = complete && editingIndex === null;
  /**
   * Reopening one battle from a finished card, presented as a takeover.
   *
   * Mutually exclusive with `collapsed` (that is the same card with nothing
   * open). While it is true the card underneath must keep reading as finished:
   * the takeover is over the top, so the strip has not gone back to being a
   * sequence and its chrome should not say it has.
   */
  const modalEdit =
    collapsedEdit === 'modal' && complete && editingIndex !== null;
  const showFinishedCard = collapsed || modalEdit;

  const duelCard = (
    <div
      className={modalEdit ? 'flex min-h-0 flex-1 flex-col pb-4 sm:block' : ''}
    >
      <H2HDuelQuestion
        matchup={matchup}
        selectedDriverId={selections[matchup._id]}
        topFivePositions={topFivePositions}
        onPick={pick}
        variant={modalEdit ? 'takeover' : 'inline'}
        // The takeover's own title already carries the team dot and name.
        showTeam={!modalEdit}
        insight={renderInsight?.(matchup)}
        // Only in the takeover: mid-sequence the row under the card already
        // says where you are and what to do, and the dashboard's duel modal
        // says exactly this in exactly this place.
        status={
          modalEdit ? (
            justSaved ? (
              <span className="inline-flex items-center gap-1.5 text-accent">
                <Check size={14} strokeWidth={3} aria-hidden="true" />
                Saved
              </span>
            ) : (
              ''
            )
          ) : undefined
        }
      />
    </div>
  );

  return (
    <div className="mx-auto w-full max-w-3xl" data-testid="h2h-duel-picker">
      {showFinishedCard ? null : <div ref={duelCardRef}>{duelCard}</div>}

      <div
        className={
          showFinishedCard
            ? 'flex flex-col gap-2'
            : 'mt-5 flex items-center justify-between gap-2'
        }
      >
        {showFinishedCard ? null : (
          <Button
            variant="text"
            size="sm"
            className="px-0! [&_svg]:translate-y-px"
            leftIcon={ArrowLeft}
            disabled={previousAskedIndex === undefined && !onExitPrevious}
            onClick={() => {
              // Back through the battles the sequence asked, not the ones
              // the Top 5 answered: those are a tap away on the pips.
              if (previousAskedIndex === undefined) {
                onExitPrevious?.();
                return;
              }
              goTo(previousAskedIndex);
            }}
          >
            <span className="max-sm:sr-only">Previous</span>
          </Button>
        )}
        <p
          ref={progressRef}
          tabIndex={-1}
          className={
            showFinishedCard
              ? 'text-center text-xl font-black text-text focus:outline-none'
              : 'sr-only'
          }
          aria-live="polite"
          data-testid="h2h-duel-progress"
        >
          {showFinishedCard ? (
            'All team-mate picks made'
          ) : askedPosition === -1 ? (
            'Set from your Top 5'
          ) : (
            <>
              {`Team-mate pick ${askedPosition + 1} of ${askedIndexes.length}`}
              {/* Focus moves straight to the next driver, past the team name
                  above the duel, so the announcement carries it. */}
              <span className="sr-only">
                {`: ${displayTeamName(matchup.team)}`}
              </span>
            </>
          )}
        </p>
        <H2HPicksBar
          matchups={matchups}
          selections={selections}
          activeIndex={collapsed ? -1 : activeIndex}
          inferredMatchupIds={inferredMatchupIds}
          onSelectIndex={goTo}
          testId="h2h-duel-strip"
          tone={showFinishedCard ? 'fill' : 'pips'}
          className={showFinishedCard ? '' : 'min-w-0 flex-1'}
        />
        {showFinishedCard ? null : (
          <span
            className="w-9 text-right text-base font-black text-text-muted tabular-nums"
            aria-hidden="true"
          >
            {askedPosition === -1
              ? ''
              : `${askedPosition + 1}/${askedIndexes.length}`}
          </span>
        )}
      </div>
      {!showFinishedCard && inferredCount > 0 ? (
        <p
          className="mt-1 text-center text-sm text-text-muted"
          data-testid="h2h-inferred-count"
        >
          {inferredCount} set from your Top 5
        </p>
      ) : null}

      {/* One battle, over the top of the finished card, so changing a call
          never moves the card or the submit button under the reader's thumb.
          Deliberately the same overlay a signed-in player gets from their
          dashboard: the difference between the two is only where the answer is
          written (a device draft here, Convex there), which is not something
          the interface should express. There is no Save button because the
          pick is the submit, and no Previous/Next because this is one battle
          rather than a sequence. */}
      {collapsedEdit === 'modal' ? (
        <PicksFocusOverlay
          open={modalEdit}
          onClose={() => setEditingIndex(null)}
          title={
            <span className="flex items-center gap-2">
              <span
                className="size-4 shrink-0 rounded-full border-2 border-ink"
                style={{ backgroundColor: teamColor }}
                aria-hidden="true"
              />
              {displayTeamName(matchup.team)}
            </span>
          }
          subtitle={
            sessionType ? `${SESSION_LABELS[sessionType]} only` : undefined
          }
          fillBody
        >
          {duelCard}
        </PicksFocusOverlay>
      ) : null}
    </div>
  );
}
