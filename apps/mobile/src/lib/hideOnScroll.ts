/** Compact tab chrome height. Keep this in lockstep with `TabChrome`. */
export const TAB_CHROME_HEIGHT = 44;

/** Below this offset the chrome is always shown (top of list, or overscroll). */
export const SHOW_AT_TOP_Y = 8;

/**
 * How far the chrome has been pulled off-screen, given a scroll delta.
 *
 * `current` and the return value are in px, 0 = fully shown,
 * `height` = fully hidden. Negative `y` (pull-to-refresh) is treated as 0 so
 * a bounce back does not slam the chrome shut.
 */
export function nextHideOffset({
  y,
  dy,
  current,
  maxY,
  height,
}: {
  y: number;
  dy: number;
  current: number;
  /**
   * The furthest the list can scroll (content height minus viewport). At or
   * past it, deltas are not the reader's: the end-of-list bounce reports an
   * upward scroll, and showing the chrome shrinks the list, which clamps the
   * offset and reports another. Together they pulled the chrome back in at
   * the bottom of the feed and every time a page was loading, and could loop.
   */
  maxY?: number;
  height?: number;
}): number {
  // Runs on the UI thread from `useHideOnScroll`, and as plain JS in tests.
  'worklet';
  if (y <= SHOW_AT_TOP_Y) {
    return 0;
  }
  if (maxY !== undefined && y >= maxY - 1) {
    return current;
  }
  // Defaulted here, not in the parameter list: a worklet only carries the
  // module constants its body reads, and a default parameter is not its body.
  const limit = height ?? TAB_CHROME_HEIGHT;
  return Math.min(limit, Math.max(0, current + dy));
}

/** Snap to shown or hidden when the finger lifts. */
export function snapHideOffset(current: number, height?: number): number {
  'worklet';
  const limit = height ?? TAB_CHROME_HEIGHT;
  return current > limit / 2 ? limit : 0;
}
