import type { HelmetMood } from '@grandprixpicks/shared/gridArt';
import { playerStripe } from '@grandprixpicks/shared/gridArt';
import { playerPaint } from '@grandprixpicks/shared/playerPaint';

import { Helmet } from './Helmet';
import type { NightPlayer } from './player';

type PlayerHelmetProps = {
  player: NightPlayer;
  mood?: HelmetMood;
  blink?: boolean;
  className?: string;
};

export function PlayerHelmet({
  player,
  mood,
  blink,
  className,
}: PlayerHelmetProps) {
  const { helmet, car } = playerPaint(player.userId, player);
  return (
    <Helmet
      fill={helmet}
      stripe={playerStripe(car, helmet)}
      mood={mood}
      accessory={player.accessory}
      seed={player.userId}
      blink={blink}
      className={className}
    />
  );
}
