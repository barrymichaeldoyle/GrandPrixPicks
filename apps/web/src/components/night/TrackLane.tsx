import type { HelmetMood } from '@grandprixpicks/shared/gridArt';
import type { CSSProperties, ReactNode } from 'react';

import type { NightPlayer } from './player';
import { PlayerCar } from './PlayerCar';
import { PlayerHelmet } from './PlayerHelmet';

type RoadProps = { className: string; children: ReactNode };

type TrackLaneProps = {
  player: NightPlayer;
  /** The player's name, or a link to them. */
  name: ReactNode;
  /** Null when the player has no score to rank. */
  rank: number | null;
  points: number | null;
  /** Where the car sits, 0 to 1. See `trackProgress`. */
  progress: number;
  isViewer?: boolean;
  mood?: HelmetMood;
  /** A short row with a helmet and no car, for far down a long board. */
  dense?: boolean;
  /**
   * Wraps the whole road, so all of it is one link. Without it the road is a
   * span and `name` can hold the link.
   */
  renderRoad?: (road: RoadProps) => ReactNode;
  /** Beside the road, outside its link: a follow button, for example. */
  trailing?: ReactNode;
  testId?: string;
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
  dense = false,
  renderRoad = ({ className, children: road }) => (
    <span className={className}>{road}</span>
  ),
  trailing,
  testId,
  children,
}: TrackLaneProps) {
  return (
    <li
      className={`night-lane ${isViewer ? 'night-you' : ''}`}
      data-viewer={isViewer || undefined}
      data-dense={dense || undefined}
      data-testid={testId}
    >
      <span className="flex items-center">
        {renderRoad({
          className: 'night-lane-road min-w-0 flex-1',
          children: (
            <>
              <span
                className="night-lane-rank"
                data-long={(rank ?? 0) > 99 || undefined}
              >
                {rank ?? '–'}
              </span>
              {dense ? (
                <span className="night-lane-helmet">
                  <PlayerHelmet player={player} mood={mood} blink={false} />
                </span>
              ) : null}
              <span className="night-lane-name">{name}</span>
              {dense ? null : (
                <span
                  className="night-lane-car"
                  style={{ '--lane-x': progress } as CSSProperties}
                >
                  <PlayerCar player={player} mood={mood} blink={isViewer} />
                </span>
              )}
              <span className="night-lane-points">{points ?? '–'}</span>
            </>
          ),
        })}
        {trailing}
      </span>
      {children}
    </li>
  );
}
