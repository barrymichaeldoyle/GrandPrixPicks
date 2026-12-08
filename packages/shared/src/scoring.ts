export type TopFiveScoreBreakdown<DriverId extends string> = {
  driverId: DriverId;
  predictedPosition: number;
  actualPosition: number | undefined;
  points: number;
};

export function scoreTopFive<DriverId extends string>(params: {
  picks: DriverId[];
  classification: DriverId[];
}): {
  total: number;
  breakdown: Array<TopFiveScoreBreakdown<DriverId>>;
} {
  const { picks, classification } = params;
  const actualPositions = new Map<DriverId, number>();

  for (let index = 0; index < classification.length; index++) {
    actualPositions.set(classification[index]!, index + 1);
  }

  let total = 0;
  const breakdown = picks.map((driverId, index) => {
    const predictedPosition = index + 1;
    const actualPosition = actualPositions.get(driverId);
    let points = 0;

    if (actualPosition !== undefined) {
      const difference = Math.abs(actualPosition - predictedPosition);

      if (difference === 0 && actualPosition <= 5) {
        points = 5;
      } else if (difference === 1) {
        points = 3;
      } else if (actualPosition <= 5) {
        points = 1;
      }
    }

    total += points;
    return { driverId, predictedPosition, actualPosition, points };
  });

  return { total, breakdown };
}

export type ScoreBand = 'exact' | 'near' | 'top5' | 'miss';

/**
 * Which scoring band a pick's points fall in: 5 exact, 3 off by one, 1 in the
 * top five, anything else a miss. Each app maps the band to its own colour
 * class, since Tailwind needs the class names written out literally.
 */
export function scoreBand(points: number): ScoreBand {
  if (points === 5) {
    return 'exact';
  }
  if (points === 3) {
    return 'near';
  }
  if (points === 1) {
    return 'top5';
  }
  return 'miss';
}
