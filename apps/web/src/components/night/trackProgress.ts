/**
 * How far round a car is, 0 to 1. `floor` is the score at the left edge: 0 for
 * one race, or a little under last place for a season, so the field spreads.
 */
export function trackProgress(
  points: number,
  leaderPoints: number,
  floor = 0,
): number {
  if (leaderPoints <= floor) {
    return 0;
  }
  return Math.min(1, Math.max(0, (points - floor) / (leaderPoints - floor)));
}

/**
 * The left edge for a season board: a little under last place, so players a
 * few points apart after many races do not all bunch up at the front.
 */
export function trackFloor(points: readonly number[]): number {
  if (points.length === 0) {
    return 0;
  }
  const last = Math.min(...points);
  const spread = Math.max(...points) - last;
  return Math.max(0, last - spread * 0.15);
}
