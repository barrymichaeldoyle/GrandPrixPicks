import {
  HELMET_VIEW_BOX,
  helmetShapes,
  playerStripe,
} from '@grandprixpicks/shared/gridArt';
import type { HelmetMood, HelmetOptions } from '@grandprixpicks/shared/gridArt';
import { playerPaint } from '@grandprixpicks/shared/playerPaint';
import type { PlayerPaintSource } from '@grandprixpicks/shared/playerPaint';
import { isSecondSeat } from '@grandprixpicks/shared/teams';
import { memo } from 'react';
import type { DimensionValue, StyleProp, ViewStyle } from 'react-native';

import { getTeamFill } from '../../lib/teamColors';
import { SvgShapes } from './SvgShapes';
import { useBlink } from './useBlink';

/** Below this the eyes are a few points tall and a blink is only a flicker. */
const BLINK_MIN_SIZE = 48;

type SizeProps = {
  /** Width in points, or a percentage of the parent. Height follows. */
  size?: DimensionValue;
  style?: StyleProp<ViewStyle>;
};

export const Helmet = memo(function Helmet({
  size = 40,
  style,
  ...options
}: HelmetOptions & SizeProps) {
  const { mood = 'ok' } = options;
  // Happy and crossed-out eyes are already closed.
  const shut = useBlink(
    (mood === 'ok' || mood === 'sad') &&
      (typeof size !== 'number' || size >= BLINK_MIN_SIZE),
  );
  return (
    <SvgShapes
      shapes={helmetShapes(options)}
      shut={shut}
      style={style}
      viewBox={HELMET_VIEW_BOX}
      width={size}
    />
  );
});

/** A driver: team colour, and a cream chin for the team's second seat. */
export const DriverHelmet = memo(function DriverHelmet({
  code,
  team,
  number,
  mood,
  size,
  style,
}: SizeProps & {
  code: string;
  team?: string | null;
  /** Shown on the helmet. Leave it out below about 60 points wide. */
  number?: number | string | null;
  mood?: HelmetMood;
}) {
  const { fill, ink } = getTeamFill(team);
  return (
    <Helmet
      chin={isSecondSeat(code)}
      fill={fill}
      ink={ink}
      mood={mood}
      number={number}
      size={size}
      style={style}
    />
  );
});

/** Whose helmet or car it is, and what they chose for it, if anything. */
export type NightPlayer = PlayerPaintSource & { userId: string };

export const PlayerHelmet = memo(function PlayerHelmet({
  player,
  mood,
  size,
  style,
}: SizeProps & { player: NightPlayer; mood?: HelmetMood }) {
  const paint = playerPaint(player.userId, player);
  return (
    <Helmet
      accessory={player.accessory}
      fill={paint.helmet}
      mood={mood}
      size={size}
      stripe={playerStripe(paint.car, paint.helmet)}
      style={style}
    />
  );
});
