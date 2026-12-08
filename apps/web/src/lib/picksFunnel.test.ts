import type { Id } from '@convex-generated/dataModel';
import { describe, expect, it } from 'vitest';

import {
  initialPicksFunnelState,
  picksFunnelReducer,
  type PicksFunnelState,
} from './picksFunnel';

const picks = ['a', 'b', 'c', 'd', 'e'] as Id<'drivers'>[];

function sync(
  state: PicksFunnelState,
  next: PicksFunnelState['step'],
  { pickerOpen = false, savedTopFive = null as Id<'drivers'>[] | null } = {},
) {
  return picksFunnelReducer(state, {
    type: 'capabilitiesChanged',
    next,
    pickerOpen,
    savedTopFive,
  });
}

describe('picksFunnelReducer', () => {
  it('fills in defaults', () => {
    expect(initialPicksFunnelState({ step: 'top5' })).toEqual({
      step: 'top5',
      topFiveComplete: false,
      topFivePicks: [],
      h2hVisited: false,
      pickerGeneration: 0,
      holdAutoAdvance: false,
    });
  });

  describe('capability sync', () => {
    it('advances from the Top 5 when the backend has moved on', () => {
      const state = initialPicksFunnelState({ step: 'top5' });
      expect(sync(state, 'h2h').step).toBe('h2h');
      expect(sync(state, 'summary').step).toBe('summary');
    });

    it('never advances while the picker is open', () => {
      const state = initialPicksFunnelState({ step: 'top5' });
      expect(sync(state, 'h2h', { pickerOpen: true }).step).toBe('top5');
      expect(sync(state, 'summary', { pickerOpen: true }).step).toBe('top5');
    });

    it('does not re-advance after Back to your Top 5', () => {
      const back = picksFunnelReducer(
        initialPicksFunnelState({ step: 'h2h', topFiveComplete: true }),
        { type: 'backToTop5' },
      );
      expect(back.step).toBe('top5');
      expect(sync(back, 'h2h').step).toBe('top5');
    });

    it('Continue clears the hold again', () => {
      const back = picksFunnelReducer(
        initialPicksFunnelState({ step: 'h2h', topFiveComplete: true }),
        { type: 'backToTop5' },
      );
      const forward = picksFunnelReducer(back, { type: 'continueToH2H' });
      expect(forward.holdAutoAdvance).toBe(false);
      expect(sync(forward, 'summary').step).toBe('summary');
    });

    it('moves the duel step on to the summary, even with the picker open', () => {
      const state = initialPicksFunnelState({ step: 'h2h' });
      expect(sync(state, 'summary', { pickerOpen: true }).step).toBe('summary');
    });

    it('never pulls back from a summary', () => {
      const state = initialPicksFunnelState({ step: 'summary' });
      expect(sync(state, 'top5').step).toBe('summary');
      expect(sync(state, 'h2h').step).toBe('summary');
    });

    it('never pulls back from the duel step to the Top 5', () => {
      const state = initialPicksFunnelState({ step: 'h2h' });
      expect(sync(state, 'top5').step).toBe('h2h');
    });

    it('adopts a saved full Top 5', () => {
      const state = initialPicksFunnelState({ step: 'top5' });
      const next = sync(state, 'top5', { savedTopFive: picks });
      expect(next.topFiveComplete).toBe(true);
      expect(next.topFivePicks).toBe(picks);
    });

    it('ignores a saved Top 5 that is not full', () => {
      const state = initialPicksFunnelState({ step: 'top5' });
      expect(sync(state, 'top5', { savedTopFive: picks.slice(0, 4) })).toBe(
        state,
      );
    });
  });

  it('Continue waits for a complete Top 5', () => {
    const state = initialPicksFunnelState({ step: 'top5' });
    expect(picksFunnelReducer(state, { type: 'continueToH2H' })).toBe(state);
    const complete = picksFunnelReducer(state, {
      type: 'topFiveCompletionChanged',
      complete: true,
    });
    const next = picksFunnelReducer(complete, { type: 'continueToH2H' });
    expect(next.step).toBe('h2h');
    expect(next.h2hVisited).toBe(true);
  });

  it('a restored draft arms the duel step without showing it', () => {
    const state = initialPicksFunnelState<'top5' | 'h2h'>({ step: 'top5' });
    const armed = picksFunnelReducer(state, { type: 'topFiveDraftRestored' });
    expect(armed).toMatchObject({
      step: 'top5',
      topFiveComplete: true,
      h2hVisited: true,
    });
    expect(picksFunnelReducer(armed, { type: 'showH2H' }).step).toBe('h2h');
  });

  it('Start over empties the card and remounts the pickers', () => {
    const state = initialPicksFunnelState({
      step: 'h2h',
      topFiveComplete: true,
      topFivePicks: picks,
      h2hVisited: true,
      pickerGeneration: 2,
    });
    expect(picksFunnelReducer(state, { type: 'startOver' })).toEqual({
      ...state,
      step: 'top5',
      topFiveComplete: false,
      topFivePicks: [],
      h2hVisited: false,
      pickerGeneration: 3,
    });
  });

  it('remountPickers only bumps the generation', () => {
    const state = initialPicksFunnelState({ step: 'summary' });
    expect(picksFunnelReducer(state, { type: 'remountPickers' })).toEqual({
      ...state,
      pickerGeneration: 1,
    });
  });

  it('returns the same state for no-op updates', () => {
    const state = initialPicksFunnelState({
      step: 'top5',
      topFivePicks: picks,
    });
    expect(
      picksFunnelReducer(state, {
        type: 'topFiveCompletionChanged',
        complete: false,
      }),
    ).toBe(state);
    expect(
      picksFunnelReducer(state, { type: 'topFivePicksChanged', picks }),
    ).toBe(state);
  });
});
