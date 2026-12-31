import type { HelmetMood } from '@grandprixpicks/shared/gridArt';

import { Podium } from '../night/Podium';

type Driver = {
  _id: string;
  code: string;
  /** What VoiceOver reads: a code like "NOR" is spoken as a word. */
  displayName?: string | null;
  team?: string | null;
  nationality?: string | null;
};

/** The face a scored pick wears: full points, some, or none. */
export function moodForPoints(points: number): HelmetMood {
  return points >= 5 ? 'happy' : points > 0 ? 'ok' : 'out';
}

/**
 * A saved Top 5 on its podium. Tapping a block opens the editor. Once the
 * session is scored each pick has its points over it.
 */
export function TopFivePicksBar({
  picks,
  drivers,
  pointsByDriver,
  onEdit,
}: {
  picks: ReadonlyArray<string>;
  drivers: ReadonlyArray<Driver>;
  /** Points per driver id, once the session is scored. */
  pointsByDriver?: ReadonlyMap<string, number>;
  onEdit?: () => void;
}) {
  const byId = new Map(drivers.map((driver) => [driver._id, driver]));
  const picked = picks
    .map((id) => byId.get(id))
    .filter((driver): driver is Driver => driver != null);

  if (picked.length === 0) {
    return null;
  }

  return (
    <Podium
      drivers={picked.map((driver) => {
        const points = pointsByDriver?.get(driver._id);
        return {
          code: driver.code,
          team: driver.team,
          nationality: driver.nationality,
          points,
          mood: points === undefined ? 'ok' : moodForPoints(points),
        };
      })}
      onPressSlot={onEdit ? () => onEdit() : undefined}
      slotAccessibilityLabel={(index) => {
        const driver = picked[index];
        return driver
          ? `Edit your Top 5. P${index + 1}, ${driver.displayName ?? driver.code}`
          : `P${index + 1}, empty`;
      }}
    />
  );
}
