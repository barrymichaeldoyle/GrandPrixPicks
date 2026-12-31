/**
 * Window size classes for iPad, the iPhone Duo's inner display and Android
 * tablets and foldables.
 *
 * Measured from the window less its side insets (`useContentWidth`), never the device or the orientation: an iPad app
 * runs in Split View and Stage Manager windows of any width, and the Duo's
 * inner display ignores the orientations an app declares. The same device can
 * be all three classes in one session.
 *
 * The thresholds are Material's window size classes. 600 is where a phone
 * layout stops filling the glass well; 840 is where two columns each keep a
 * usable width. Between them (the Duo's inner display upright, iPad mini and
 * 11-inch iPads in portrait, half of a Split View) one column is still right,
 * just not stretched to the edges.
 */
export type LayoutClass = 'compact' | 'medium' | 'expanded';

const MEDIUM_MIN_WIDTH = 600;
const EXPANDED_MIN_WIDTH = 840;

/**
 * The widest a single column of rows gets. Wider and a row's name and its
 * points sit so far apart the eye loses the line between them.
 */
export const READABLE_MAX_WIDTH = 640;

const TAB_BAR_ITEMS_HEIGHT = 42;
const TAB_BAR_MIN_BOTTOM = 14;

/**
 * The bottom tab bar's height for a given bottom safe-area inset, home
 * indicator included. Shared so anything pinned above the bar (the toast)
 * clears it by the same number.
 *
 * 76pt on a Face ID iPhone (34pt inset), which is what the bar was fixed at.
 * Fixed, it was also 76pt on a phone with a home button and no inset, where
 * 20pt of that was empty bar.
 *
 * On iOS the labels may sit in the inset beside the home indicator. Android's
 * inset holds the gesture bar or the three navigation buttons, so there the
 * whole inset goes below the items (`tabBarPaddingBottom`).
 */
export function tabBarHeight(bottomInset: number, os: string): number {
  if (os === 'android') {
    return TAB_BAR_ITEMS_HEIGHT + TAB_BAR_MIN_BOTTOM + bottomInset;
  }
  return TAB_BAR_ITEMS_HEIGHT + Math.max(bottomInset, TAB_BAR_MIN_BOTTOM);
}

const TAB_BAR_PADDING = 6;

export function tabBarPaddingBottom(bottomInset: number, os: string): number {
  return os === 'android' ? bottomInset + TAB_BAR_PADDING : TAB_BAR_PADDING;
}

const MAIN_MAX_WIDTH = 760;
const SIDE_MIN_WIDTH = 360;
const SIDE_MAX_WIDTH = 460;

/**
 * The two columns of an expanded window. The side column is a phone's width
 * and grows with the window; the main one takes the rest. Both stop growing,
 * so a 13-inch iPad on its side fills up without rows a foot long.
 */
export function paneWidths(width: number): { main: number; side: number } {
  const side = Math.round(
    Math.min(SIDE_MAX_WIDTH, Math.max(SIDE_MIN_WIDTH, width * 0.38)),
  );
  return { main: Math.min(MAIN_MAX_WIDTH, width - side), side };
}

/** Margin an editor keeps either side of its column on a big window. */
const EDITOR_MARGIN = 32;

/**
 * The column a full-screen editor (`PickEditorModal`) is drawn in. It holds
 * art rather than rows of text, so it goes wider than `READABLE_MAX_WIDTH`.
 */
export function editorColumnWidth(width: number): number {
  return Math.max(
    Math.min(width, READABLE_MAX_WIDTH),
    Math.min(MAIN_MAX_WIDTH, width - EDITOR_MARGIN * 2),
  );
}

/**
 * Two equal columns of short rows (Races, Settings) in an expanded window,
 * each about as wide as a phone and a half.
 */
export const PAIRED_COLUMNS = {
  width: '100%',
  maxWidth: 1080,
  alignSelf: 'center',
} as const;

/** The widest column art is drawn at phone size in. */
const PHONE_COLUMN_WIDTH = 450;
const MAX_ART_SCALE = 1.6;

/**
 * How much bigger than on a phone the podium, the circuit, the start lights
 * and a race's name are drawn in a column this wide. 1 on every phone.
 */
export function artScale(columnWidth: number): number {
  return Math.min(MAX_ART_SCALE, Math.max(1, columnWidth / PHONE_COLUMN_WIDTH));
}

export function layoutClassForWidth(width: number): LayoutClass {
  if (width >= EXPANDED_MIN_WIDTH) {
    return 'expanded';
  }
  if (width >= MEDIUM_MIN_WIDTH) {
    return 'medium';
  }
  return 'compact';
}

/**
 * Centres a scroll view's content in a column no wider than
 * `READABLE_MAX_WIDTH`. On a phone the window is narrower than the cap, so
 * this changes nothing there.
 *
 * Applied to the content container rather than the scroll view, so the
 * margins either side still scroll the list and its indicator stays at the
 * window edge.
 */
export const READABLE_COLUMN = {
  width: '100%',
  maxWidth: READABLE_MAX_WIDTH,
  alignSelf: 'center',
} as const;
