import { useLayoutEffect, useRef, type ReactNode } from 'react';

import { animateHeight } from '@/lib/animateHeight';

/**
 * A block that slides open and closed. Closed, it is hidden but still in the
 * HTML. Put padding on a child, not here: a padded block cannot reach zero.
 */
export function Fold({
  id,
  open,
  closedClassName = 'hidden',
  children,
}: {
  id?: string;
  open: boolean;
  /** How it hides, for a block that only folds at some widths. */
  closedClassName?: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const shown = useRef(open);

  useLayoutEffect(() => {
    const element = ref.current;
    if (!element || shown.current === open) {
      return;
    }
    shown.current = open;
    // Held on screen while it closes, over the class that hides it.
    element.style.display = 'block';
    animateHeight(element, open, () => {
      element.style.display = '';
    });
  }, [open]);

  return (
    <div ref={ref} id={id} className={open ? undefined : closedClassName}>
      {children}
    </div>
  );
}
