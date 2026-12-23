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
  return `${gap.toLocaleString()} ${gap === 1 ? 'point' : 'points'} behind`;
}
