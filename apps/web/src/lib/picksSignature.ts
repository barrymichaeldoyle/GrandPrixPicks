/**
 * A comparable string for a set of picks, for "has this changed since it was
 * saved?" checks and for resetting auto-save timers.
 *
 * A Top 5 is an ordered list, so its order is part of the signature. Duel
 * picks are keyed by matchup, so theirs is key-order-free: a merged object
 * compares equal to a saved one that lists the same calls in another order.
 */
export function picksSignature(
  picks: readonly string[] | Readonly<Record<string, string>>,
): string {
  if (isPickList(picks)) {
    return JSON.stringify(picks);
  }
  return JSON.stringify(
    Object.keys(picks)
      .sort()
      .map((key) => [key, picks[key]]),
  );
}

function isPickList(
  picks: readonly string[] | Readonly<Record<string, string>>,
): picks is readonly string[] {
  return Array.isArray(picks);
}
