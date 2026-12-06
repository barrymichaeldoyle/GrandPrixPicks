import {
  DEFAULT_PICKS_USED_LINE,
  type DefaultApplied,
} from '@grandprixpicks/shared/ownPicks';

/**
 * The line under a locked, unscored session whose picks came from default
 * picks, as web's dashboard (`DashboardPicksSummary`) prints it. Null
 * otherwise: mobile's card has no "Locked in" line for picks the player made.
 */
export function defaultPicksSessionLine({
  editable,
  hasResult,
  hasCard,
  defaultApplied,
}: {
  editable: boolean;
  hasResult: boolean;
  hasCard: boolean;
  defaultApplied: DefaultApplied | undefined;
}): string | null {
  if (editable || hasResult || !hasCard) {
    return null;
  }
  return defaultApplied?.top5 || defaultApplied?.h2h
    ? DEFAULT_PICKS_USED_LINE
    : null;
}
