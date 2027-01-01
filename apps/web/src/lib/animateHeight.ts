import { prefersReducedMotion } from './motion';

const FOLD_MS = 220;

const running = new WeakMap<HTMLElement, Animation>();

/**
 * Slide a block open or closed between nothing and its own height.
 *
 * Call it with the block displayed. `overflow: clip` rather than `hidden`, and
 * a height rather than a grid row: neither starts a new formatting context, so
 * a story still wraps around the picture floated beside it. A press halfway
 * through turns it around from where it is.
 */
export function animateHeight(
  element: HTMLElement,
  open: boolean,
  onDone?: () => void,
) {
  const previous = running.get(element);
  const current = previous ? element.getBoundingClientRect().height : null;
  previous?.cancel();
  running.delete(element);

  if (typeof element.animate !== 'function' || prefersReducedMotion()) {
    onDone?.();
    return;
  }

  const full = element.getBoundingClientRect().height;
  const from = current ?? (open ? 0 : full);
  const animation = element.animate(
    [
      { height: `${from}px`, overflow: 'clip' },
      { height: `${open ? full : 0}px`, overflow: 'clip' },
    ],
    { duration: FOLD_MS, easing: 'ease-out' },
  );
  running.set(element, animation);
  animation.onfinish = () => {
    running.delete(element);
    onDone?.();
  };
}
