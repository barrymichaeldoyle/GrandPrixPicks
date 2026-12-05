import { useEffect, useState } from 'react';

import { useCallbackRef } from '@/hooks/useCallbackRef';

/**
 * How much of the element has to be on screen before it counts as seen. A
 * block whose top edge has only just crossed the bottom of the viewport is on
 * the page, not in front of anyone.
 */
const SEEN_INSET_PX = 96;

/**
 * Calls `onSeen` once, the first time the element it is attached to is on
 * screen, for the life of the mount.
 *
 * For analytics: "this block rendered" and "a player looked at it" are
 * different facts on a page whose phone visitors mostly never scroll, and
 * only the second says whether the block is doing anything.
 *
 * Returns a ref callback rather than taking a ref, so it works on an element
 * that mounts after the component does.
 */
export function useSeenOnce(onSeen: () => void) {
  const [element, setElement] = useState<Element | null>(null);
  const [seen, setSeen] = useState(false);
  const notify = useCallbackRef(onSeen);

  useEffect(() => {
    if (
      seen ||
      element === null ||
      typeof IntersectionObserver !== 'function'
    ) {
      return;
    }
    // A batch queued before `disconnect` can still be delivered after it.
    let reported = false;
    const observer = new IntersectionObserver(
      (entries) => {
        if (!reported && entries.some((entry) => entry.isIntersecting)) {
          reported = true;
          observer.disconnect();
          setSeen(true);
          notify();
        }
      },
      { rootMargin: `0px 0px -${SEEN_INSET_PX}px 0px` },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [element, seen, notify]);

  return setElement;
}
