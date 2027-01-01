import type { HelmetMood } from '@grandprixpicks/shared/gridArt';

import { CodePlate } from '../night/CodePlate';
import { DriverHelmet } from '../night/DriverHelmet';
import { PointsBall } from '../night/PointsBall';

/** What a scored pick's driver makes of it. */
function pickMood(points?: number): HelmetMood {
  return points === 5 ? 'happy' : points === 0 ? 'out' : 'ok';
}

/** A player's pick in one of the five slots: the plate, and what it scored. */
export function PickSlot({
  code,
  team,
  displayName,
  points,
  predictedPosition,
  helmet = false,
}: {
  code: string;
  team?: string | null;
  displayName?: string | null;
  points?: number;
  predictedPosition: number;
  /** Off in a board of many players, where fifty faces would be noise. */
  helmet?: boolean;
}) {
  const label = displayName ?? code;
  const description =
    points === undefined
      ? `P${predictedPosition}: ${label}`
      : `P${predictedPosition}: ${label}, ${points} ${points === 1 ? 'point' : 'points'}`;

  return (
    <span title={description} className="relative block w-full">
      <span className="sr-only">{description}</span>
      <span aria-hidden="true" className="flex w-full flex-col items-center">
        {helmet ? (
          <DriverHelmet
            code={code}
            team={team}
            mood={pickMood(points)}
            blink={false}
            className="-mb-1.5 w-3/5 max-w-10"
          />
        ) : null}
        <CodePlate
          code={code}
          team={team}
          size="sm"
          className="relative w-full min-w-0 text-sm"
        />
        {points === undefined ? null : (
          <PointsBall points={points} size="xs" className="relative -mt-1.5" />
        )}
      </span>
    </span>
  );
}

/** The published finishing position, above the players' picks. No ball. */
export function ResultSlot({
  code,
  team,
  displayName,
  position,
}: {
  code: string;
  team?: string | null;
  displayName?: string | null;
  position: number;
}) {
  return (
    <span
      title={`P${position}: ${displayName ?? code}`}
      className="flex w-full flex-col items-center"
    >
      <CodePlate code={code} team={team} className="w-full min-w-0" />
    </span>
  );
}

/** Empty slot, so a partial set of picks still lines up with the result row. */
export function EmptySlot() {
  return (
    <span
      className="block h-7 w-full rounded-sm border bg-panel-deep"
      aria-hidden
    />
  );
}
