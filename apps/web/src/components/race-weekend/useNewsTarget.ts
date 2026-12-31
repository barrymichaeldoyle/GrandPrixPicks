import type { RefObject } from 'react';
import { useEffect, useState } from 'react';

import { hashId } from '@/lib/hashId';

/**
 * The story a `#news-…` link points at, when it is inside `sectionRef`, and
 * keeps the page on it.
 *
 * The browser cannot do this alone. Headlines on other pages arrive by
 * `pushState`, which never updates `:target`; the story may be closed or behind
 * the "more" button, so the caller opens it from the returned id first; and
 * content above it settles after the jump and pushes it back down the page.
 */
export function useNewsTarget(
  sectionRef: RefObject<HTMLElement | null>,
): string | null {
  // An object, so the same link pressed twice scrolls twice.
  const [target, setTarget] = useState<{ id: string } | null>(null);

  useEffect(() => {
    function readHash() {
      const id = hashId(window.location.hash);
      const element = id.startsWith('news-')
        ? document.getElementById(id)
        : null;
      setTarget(
        element && sectionRef.current?.contains(element) ? { id } : null,
      );
    }
    readHash();
    window.addEventListener('hashchange', readHash);
    return () => window.removeEventListener('hashchange', readHash);
  }, [sectionRef]);

  useEffect(() => {
    const element = target ? document.getElementById(target.id) : null;
    if (!element) {
      return;
    }
    element.scrollIntoView();
    return followLayoutUntilSettled(element);
  }, [target]);

  return target?.id ?? null;
}

/** Long enough for the hero and photos above to settle on a slow phone. */
const FOLLOW_LAYOUT_MS = 2500;

/**
 * Keeps `target` at the top of the viewport while the page above it is still
 * changing height, and lets go the moment the reader takes over.
 *
 * Instant rather than smooth: the first jump has already animated, and these
 * are corrections of a few hundred pixels that should read as the card staying
 * put, not as the page moving again.
 */
function followLayoutUntilSettled(target: HTMLElement): () => void {
  if (typeof ResizeObserver === 'undefined') {
    return () => {};
  }
  // `observe` reports the current size once straight away. That is not a
  // change, and answering it would cut the first, smooth scroll short.
  let initial = true;
  const observer = new ResizeObserver(() => {
    if (initial) {
      initial = false;
      return;
    }
    target.scrollIntoView({ behavior: 'instant' });
  });
  observer.observe(document.body);

  const intents = ['wheel', 'touchstart', 'keydown', 'pointerdown'] as const;
  const timer = window.setTimeout(stop, FOLLOW_LAYOUT_MS);
  function stop() {
    observer.disconnect();
    window.clearTimeout(timer);
    for (const type of intents) {
      window.removeEventListener(type, stop);
    }
  }
  for (const type of intents) {
    window.addEventListener(type, stop, { passive: true });
  }
  return stop;
}
