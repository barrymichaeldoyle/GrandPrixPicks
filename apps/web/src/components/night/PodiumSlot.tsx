import type { HelmetMood } from '@grandprixpicks/shared/gridArt';

import { Flag } from '@/components/Flag';

import { DriverHelmet } from './DriverHelmet';
import { plateStyle } from './plateStyle';
import { PointsBall } from './PointsBall';

type PodiumSlotProps = {
  position: number;
  driver?: {
    code: string;
    team: string | null | undefined;
    /** ISO country code, for the driver's flag. */
    nationality?: string | null;
  } | null;
  /** The empty slot the next pick goes to. */
  next?: boolean;
  mood?: HelmetMood;
  points?: number;
  /** Plays once when it changes: a pick landing, a scored pick, a miss. */
  motion?: 'land' | 'hit' | 'miss';
  className?: string;
};

/**
 * One step of a podium. Built from spans, so it can go inside a button. Goes in
 * a `Podium`, which sets the heights.
 */
export function PodiumSlot({
  position,
  driver,
  next = false,
  mood,
  points,
  motion,
  className = '',
}: PodiumSlotProps) {
  const state = driver ? 'filled' : next ? 'next' : 'empty';
  return (
    <span
      className={`night-slot ${className}`}
      data-state={state}
      data-motion={motion}
      style={driver ? plateStyle(driver.team) : undefined}
    >
      {points !== undefined ? (
        <PointsBall
          points={points}
          className="relative z-2 mb-2 sm:h-12 sm:min-w-12 sm:text-2xl"
        />
      ) : null}
      <span className="night-slot-top">
        {driver ? (
          <DriverHelmet code={driver.code} team={driver.team} mood={mood} />
        ) : null}
      </span>
      <span className="night-slot-block">
        <span className="night-slot-position">{position}</span>
        {driver ? (
          <>
            <span className="night-slot-code">{driver.code}</span>
            {driver.nationality ? (
              <Flag code={driver.nationality} size="md" />
            ) : null}
          </>
        ) : null}
      </span>
    </span>
  );
}
