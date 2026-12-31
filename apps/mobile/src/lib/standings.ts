type Calendar = { season: number; races: readonly { status: string }[] };

export function finalStandings(
  year: number | undefined,
  calendar: Calendar | undefined,
) {
  if (!calendar || year === undefined) {
    return false;
  }
  return (
    year < calendar.season ||
    (year === calendar.season &&
      calendar.races.length > 0 &&
      calendar.races.every(
        (r) => r.status === 'finished' || r.status === 'cancelled',
      ))
  );
}

export function standingDetail(
  rank: number,
  points: number,
  leaderPoints: number | undefined,
  final: boolean,
) {
  if (rank === 1) {
    return final ? 'Season champion' : null;
  }
  if (leaderPoints === undefined || leaderPoints <= points) {
    return null;
  }
  const gap = leaderPoints - points;
  return `${gap} ${gap === 1 ? 'point' : 'points'} behind`;
}

/**
 * The points at the left end of a season board: a little under the last player
 * on the first page, so players a few points apart after many races do not all
 * bunch up at the right. The first page only, so that a page arriving does not
 * move every car already on screen.
 */
export function boardFloor(firstPage: readonly { points: number }[]): number {
  if (firstPage.length === 0) {
    return 0;
  }
  const points = firstPage.map((entry) => entry.points);
  const last = Math.min(...points);
  return Math.max(0, last - (Math.max(...points) - last) * 0.15);
}
