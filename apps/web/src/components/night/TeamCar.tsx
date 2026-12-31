import {
  TEAM_CAR_VIEW_BOX,
  teamCarShapes,
} from '@grandprixpicks/shared/gridArt';

import { teamColor } from '@/lib/teamColors';

import { SvgShapes } from './SvgShapes';

type TeamCarProps = {
  team: string | null | undefined;
  className?: string;
};

export function TeamCar({ team, className = '' }: TeamCarProps) {
  return (
    <svg
      viewBox={TEAM_CAR_VIEW_BOX}
      className={`night-svg ${className}`}
      aria-hidden="true"
      focusable="false"
    >
      <SvgShapes shapes={teamCarShapes(teamColor(team))} />
    </svg>
  );
}
