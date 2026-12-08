import type { Id } from '@convex-generated/dataModel';
import { useReducer, useState } from 'react';

import {
  picksFunnelReducer,
  type PicksFunnelAction,
  type PicksFunnelState,
  type PicksFunnelStep,
} from '@/lib/picksFunnel';

/**
 * The step state of a two-step picks card (Top 5, then team-mate duels), shared
 * by the dashboard and the landing card. Pass `'top5' | 'h2h'` as `Step` for a
 * card without a saved summary; the dashboard uses the full union.
 *
 * `init` runs once, like a `useState` initializer. The returned callbacks are
 * stable, so they are safe to hand to forms that report from effects.
 */
export function usePicksFunnel<Step extends PicksFunnelStep = PicksFunnelStep>(
  init: () => PicksFunnelState<Step>,
) {
  const [state, dispatch] = useReducer(picksFunnelReducer, undefined, init);

  // Built once: `dispatch` is stable, so these are too. A state initializer
  // rather than `useMemo`, which lint reserves for React Compiler (and the
  // compiler only runs in production, where dev would otherwise loop).
  const [actions] = useState(() => ({
    dispatch: dispatch as (action: PicksFunnelAction) => void,
    setTopFiveComplete: (complete: boolean) =>
      dispatch({ type: 'topFiveCompletionChanged', complete }),
    setTopFivePicks: (picks: Id<'drivers'>[]) =>
      dispatch({ type: 'topFivePicksChanged', picks }),
  }));

  return [state as PicksFunnelState<Step>, actions] as const;
}
