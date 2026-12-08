/**
 * Slot number (1-5) per picked driver, so a team-mate battle can show the call
 * already made about that driver in the Top 5 instead of asking twice.
 */
export function topFivePositions(
  picks: readonly string[],
): Record<string, number> {
  return Object.fromEntries(
    picks.map((driverId, index) => [driverId, index + 1]),
  );
}
