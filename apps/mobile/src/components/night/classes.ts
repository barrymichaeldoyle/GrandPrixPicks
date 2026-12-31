/**
 * The surfaces, as class strings. Panels sit on the night, rows sit in panels,
 * and nothing sits in a panel that looks like a panel.
 *
 * None of these carries an `active:` class: a Pressable that gains or loses one
 * after its first render is remounted. Add it to every state or to none.
 */

/** A big round container. Clips its rows to the corner. */
export const nightPanel =
  'overflow-hidden rounded-2xl border-4 border-ink bg-panel';

/** The road the `TrackLane`s run on. */
export const nightTrack =
  'overflow-hidden rounded-2xl border-4 border-ink bg-row-hover';

/** A row that stands on the night by itself. */
export const nightRow =
  'min-h-[56px] flex-row items-center gap-2 rounded-lg border-4 border-ink bg-panel px-3 py-2';

/** The same row when it is next, or yours. Its text is `text-ink`. */
export const nightRowNext =
  'min-h-[56px] flex-row items-center gap-2 rounded-lg border-4 border-ink bg-accent px-3 py-2';

/** A row inside a panel, with an ink line above every one but the first. */
export const nightPanelRow =
  'min-h-[56px] flex-row items-center gap-2 px-3 py-2';
export const nightPanelRowDivider = 'border-t-[3px] border-ink';

/** A text field. The brighter outline is what says it is empty and yours. */
export const nightInput =
  'min-h-[52px] rounded-lg border-[3px] border-border-strong bg-surface-sunken px-3.5 text-[17px] text-foreground';

/** A small label on cream, such as a finishing position or a countdown. */
export const nightChip =
  'self-start rounded-full border-[3px] border-ink bg-foreground px-3 py-1';
