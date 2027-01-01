import type { HelmetMood } from '@grandprixpicks/shared/gridArt';
import { CAR_VIEW_BOX, playerCarShapes } from '@grandprixpicks/shared/gridArt';
import { playerPaint } from '@grandprixpicks/shared/playerPaint';

import { blinkOffset } from './blinkOffset';
import type { NightPlayer } from './player';
import { SvgShapes } from './SvgShapes';

type PlayerCarProps = {
  player: NightPlayer;
  mood?: HelmetMood;
  blink?: boolean;
  className?: string;
};

export function PlayerCar({
  player,
  mood,
  blink = true,
  className = '',
}: PlayerCarProps) {
  const { helmet, car } = playerPaint(player.userId, player);
  return (
    <svg
      viewBox={CAR_VIEW_BOX}
      className={`night-svg ${className}`}
      aria-hidden="true"
      focusable="false"
    >
      <SvgShapes
        shapes={playerCarShapes(car, helmet, mood, player.accessory)}
        blinkOffset={blink && blinkOffset(player.userId)}
      />
    </svg>
  );
}
