/**
 * The pool tile just pressed turns disabled, and a disabled button drops
 * keyboard focus to <body>. These two carry focus to the next tile that can
 * still be picked, for both Top 5 pickers.
 */

/** The focused pool tile's id, or null when focus is anywhere else. */
export function focusedPoolTile(): string | null {
  const active = document.activeElement;
  return active instanceof HTMLElement &&
    active.closest('[data-testid="driver-pool"]')
    ? (active.dataset.testid ?? null)
    : null;
}

/** Focuses the next enabled tile after `pressedTestId`, wrapping round. */
export function focusNextPoolTile(
  picker: ParentNode | null | undefined,
  pressedTestId: string,
) {
  const tiles = Array.from(
    picker?.querySelectorAll<HTMLButtonElement>(
      '[data-testid="driver-pool"] button[data-testid^="driver-"]',
    ) ?? [],
  );
  const pressedIndex = tiles.findIndex(
    (tile) => tile.dataset.testid === pressedTestId,
  );
  const next =
    tiles.slice(pressedIndex + 1).find((tile) => !tile.disabled) ??
    tiles.find((tile) => !tile.disabled);
  next?.focus({ preventScroll: true });
}
