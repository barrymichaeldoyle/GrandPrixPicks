import type { Id } from '@convex-generated/dataModel';
import { useRef } from 'react';

import { prefersReducedMotion } from '@/lib/motion';
import { useIsomorphicLayoutEffect } from '@/lib/useIsomorphicLayoutEffect';

/**
 * Flies a tapped helmet from the tray to its podium block, which squashes under
 * the landing. The pick is already made when it starts: nothing waits for it.
 *
 * `launch` runs in the tap, before the pick re-renders the board, because that
 * is the last moment the helmet's place in the tray can be measured.
 */
export function usePickHop(picks: Id<'drivers'>[]) {
  const boardRef = useRef<HTMLDivElement>(null);
  const flight = useRef<{ index: number; from: DOMRect } | null>(null);

  function launch(helmet: Element | null, index: number) {
    if (helmet && !prefersReducedMotion()) {
      flight.current = { index, from: helmet.getBoundingClientRect() };
    }
  }

  useIsomorphicLayoutEffect(() => {
    const hop = flight.current;
    flight.current = null;
    if (!hop) {
      return;
    }
    const slot = boardRef.current?.querySelector(
      `[data-testid="picked-driver-${hop.index + 1}"]`,
    );
    const helmet = slot?.querySelector('.night-slot-top');
    const block = slot?.querySelector('.night-slot-block');
    if (!helmet || !block || typeof helmet.animate !== 'function') {
      return;
    }
    const to = helmet.getBoundingClientRect();
    const x = hop.from.left + hop.from.width / 2 - (to.left + to.width / 2);
    const y = hop.from.top + hop.from.height / 2 - (to.top + to.height / 2);
    helmet.animate(
      [
        {
          transform: `translate(${x}px, ${y}px) scale(${hop.from.width / to.width})`,
          easing: 'ease-out',
        },
        {
          transform: `translate(${x * 0.3}px, -46px) scale(1.12) rotate(-12deg)`,
          offset: 0.55,
          easing: 'ease-in',
        },
        { transform: 'translate(0, 5px) scale(1.12, 0.86)', offset: 0.8 },
        { transform: 'none' },
      ],
      { duration: 460 },
    );
    block.animate(
      [
        { transform: 'none' },
        { transform: 'translateY(7px)', offset: 0.35 },
        { transform: 'none' },
      ],
      { duration: 300, delay: 350, easing: 'ease-out' },
    );
  }, [picks]);

  return { boardRef, launch };
}
