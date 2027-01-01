/** "1 pt", "12 pts". */
export function formatPts(points: number): string {
  return `${points} ${points === 1 ? 'pt' : 'pts'}`;
}

/** "1 point", "12 points". */
export function formatPoints(points: number): string {
  return `${points} ${points === 1 ? 'point' : 'points'}`;
}
