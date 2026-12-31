import type { HelmetMood } from '@grandprixpicks/shared/gridArt';
import type { CSSProperties, ReactNode } from 'react';

import type { NightPlayer } from './player';
import { PlayerCar } from './PlayerCar';

type TrackLaneProps = {
  player: NightPlayer;
  /** The player's name, or a link to them. */
  name: ReactNode;
  rank: number;
  points: number;
  /** Where the car sits, 0 to 1. See `trackProgress`. */
  progress: number;
  isViewer?: boolean;
  mood?: HelmetMood;
  /** Under the road, inside the lane: a player's picks, for example. */
  children?: ReactNode;
};

export function TrackLane({
  player,
  name,
  rank,
  points,
  progress,
  isViewer = false,
  mood,
  children,
}: TrackLaneProps) {
  return (
    <li
      className={`night-lane ${isViewer ? 'night-you' : ''}`}
      data-viewer={isViewer || undefined}
    >
      <span className="night-lane-road">
        <span className="night-lane-rank">{rank}</span>
        <span className="night-lane-name">{name}</span>
        <span
          className="night-lane-car"
          style={{ '--lane-x': progress } as CSSProperties}
        >
          <PlayerCar player={player} mood={mood} blink={isViewer} />
        </span>
        <span className="night-lane-points">{points}</span>
      </span>
      {children}
    </li>
  );
}
