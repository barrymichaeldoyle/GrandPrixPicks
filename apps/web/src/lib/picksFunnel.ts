import type { Id } from '@convex-generated/dataModel';

/**
 * Where a two-step picks card is: the Top 5, the team-mate duels, or (on the
 * dashboard only) the saved summary once both are done. The landing card never
 * reaches `summary`; it only ever dispatches actions that stay on the first two.
 */
export type PicksFunnelStep = 'top5' | 'h2h' | 'summary';

export type PicksFunnelState<Step extends PicksFunnelStep = PicksFunnelStep> = {
  step: Step;
  topFiveComplete: boolean;
  topFivePicks: Id<'drivers'>[];
  /** Arms the matchups query and mounts the team-mate step. Never unset by
   *  navigation, only by "Start over". */
  h2hVisited: boolean;
  /** Bumped to remount the pickers with empty in-memory state. */
  pickerGeneration: number;
  /**
   * Set by "Back to your Top 5" so the capability sync does not immediately
   * re-advance a player the backend already considers done with step 1.
   */
  holdAutoAdvance: boolean;
};

export type PicksFunnelAction =
  | { type: 'topFiveCompletionChanged'; complete: boolean }
  | { type: 'topFivePicksChanged'; picks: Id<'drivers'>[] }
  /** Continue to the duels; ignored until the Top 5 is complete. */
  | { type: 'continueToH2H' }
  | { type: 'backToTop5' }
  /** Opening the picker on the duel step mounts that step. */
  | { type: 'h2hVisited' }
  /** A restored full Top 5 draft: arm the duel step out of sight. */
  | { type: 'topFiveDraftRestored' }
  /** The duel step is ready to show (its chunk has loaded). */
  | { type: 'showH2H' }
  | { type: 'remountPickers' }
  | { type: 'startOver' }
  /**
   * The backend's view of the weekend moved (e.g. after an auto-save). Steps
   * only ever move forward from here: never pull a player back from a summary,
   * and never advance while the picker is open, because the player drives the
   * steps there.
   */
  | {
      type: 'capabilitiesChanged';
      next: PicksFunnelStep;
      pickerOpen: boolean;
      savedTopFive: Id<'drivers'>[] | null;
    };

export function initialPicksFunnelState<Step extends PicksFunnelStep>(
  init: Pick<PicksFunnelState<Step>, 'step'> &
    Partial<Omit<PicksFunnelState<Step>, 'step'>>,
): PicksFunnelState<Step> {
  return {
    topFiveComplete: false,
    topFivePicks: [],
    h2hVisited: false,
    pickerGeneration: 0,
    holdAutoAdvance: false,
    ...init,
  };
}

function nextStepFromCapabilities(
  current: PicksFunnelStep,
  next: PicksFunnelStep,
  {
    pickerOpen,
    holdAutoAdvance,
  }: { pickerOpen: boolean; holdAutoAdvance: boolean },
): PicksFunnelStep {
  if (current === 'top5' && (next === 'h2h' || next === 'summary')) {
    // While the picker is open the player drives the steps. The Top 5 saves the
    // instant it is complete, so this fires on the same beat as the
    // celebration: advancing here would snatch the finished card away before
    // they had looked at it.
    if (holdAutoAdvance || pickerOpen) {
      return current;
    }
    return next;
  }
  if (current === 'h2h' && next === 'summary') {
    return 'summary';
  }
  return current;
}

export function picksFunnelReducer(
  state: PicksFunnelState,
  action: PicksFunnelAction,
): PicksFunnelState {
  switch (action.type) {
    case 'topFiveCompletionChanged':
      return state.topFiveComplete === action.complete
        ? state
        : { ...state, topFiveComplete: action.complete };
    case 'topFivePicksChanged':
      return state.topFivePicks === action.picks
        ? state
        : { ...state, topFivePicks: action.picks };
    case 'continueToH2H':
      if (!state.topFiveComplete) {
        return state;
      }
      return {
        ...state,
        holdAutoAdvance: false,
        h2hVisited: true,
        step: 'h2h',
      };
    case 'backToTop5':
      return { ...state, holdAutoAdvance: true, step: 'top5' };
    case 'h2hVisited':
      return state.h2hVisited ? state : { ...state, h2hVisited: true };
    case 'topFiveDraftRestored':
      return { ...state, topFiveComplete: true, h2hVisited: true };
    case 'showH2H':
      return state.step === 'h2h' ? state : { ...state, step: 'h2h' };
    case 'remountPickers':
      return { ...state, pickerGeneration: state.pickerGeneration + 1 };
    case 'startOver':
      return {
        ...state,
        step: 'top5',
        topFivePicks: [],
        topFiveComplete: false,
        h2hVisited: false,
        pickerGeneration: state.pickerGeneration + 1,
      };
    case 'capabilitiesChanged': {
      const step = nextStepFromCapabilities(state.step, action.next, {
        pickerOpen: action.pickerOpen,
        holdAutoAdvance: state.holdAutoAdvance,
      });
      const saved = action.savedTopFive;
      if (saved?.length === 5) {
        return { ...state, step, topFiveComplete: true, topFivePicks: saved };
      }
      return step === state.step ? state : { ...state, step };
    }
  }
}
