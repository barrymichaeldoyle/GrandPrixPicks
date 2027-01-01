import {
  CAR_VIEW_BOX,
  playerCarShapes,
  TEAM_CAR_VIEW_BOX,
  teamCarShapes,
} from '@grandprixpicks/shared/gridArt';
import type { HelmetMood } from '@grandprixpicks/shared/gridArt';
import { playerPaint } from '@grandprixpicks/shared/playerPaint';
import { memo } from 'react';
import type { DimensionValue, StyleProp, ViewStyle } from 'react-native';

import { getTeamFill } from '../../lib/teamColors';
import type { NightPlayer } from './Helmet';
import { SvgShapes } from './SvgShapes';

type SizeProps = {
  /** Width in points, or a percentage of the parent. Height follows. */
  size?: DimensionValue;
  style?: StyleProp<ViewStyle>;
};

/** A player in their own car. */
export const PlayerCar = memo(function PlayerCar({
  player,
  mood,
  size = 78,
  style,
}: SizeProps & { player: NightPlayer; mood?: HelmetMood }) {
  const paint = playerPaint(player.userId, player);
  return (
    <SvgShapes
      shapes={playerCarShapes(paint.car, paint.helmet, mood, player.accessory)}
      style={style}
      viewBox={CAR_VIEW_BOX}
      width={size}
    />
  );
});

/** A team's car with an empty seat, for a story about the team. */
export const TeamCar = memo(function TeamCar({
  team,
  size = 78,
  style,
}: SizeProps & { team?: string | null }) {
  return (
    <SvgShapes
      shapes={teamCarShapes(getTeamFill(team).fill)}
      style={style}
      viewBox={TEAM_CAR_VIEW_BOX}
      width={size}
    />
  );
});
