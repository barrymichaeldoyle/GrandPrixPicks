import type { HelmetMood } from '@grandprixpicks/shared/gridArt';
import { isSecondSeat } from '@grandprixpicks/shared/teams';

import { readableTeamFill, teamColor } from '@/lib/teamColors';

import { Helmet } from './Helmet';

type DriverHelmetProps = {
  code: string;
  team: string | null | undefined;
  number?: number | string | null;
  mood?: HelmetMood;
  blink?: boolean;
  className?: string;
};

export function DriverHelmet({
  code,
  team,
  number,
  mood,
  blink,
  className,
}: DriverHelmetProps) {
  const { fill, ink } = readableTeamFill(teamColor(team));
  return (
    <Helmet
      fill={fill}
      ink={ink}
      number={number}
      chin={isSecondSeat(code)}
      mood={mood}
      seed={code}
      blink={blink}
      className={className}
    />
  );
}
