import type { CSSProperties } from 'react';

import { readableTeamFill, teamColor } from '@/lib/teamColors';

/** The team-colour fill and its ink, for `.night-plate` and podium blocks. */
export function plateStyle(team: string | null | undefined): CSSProperties {
  const { fill, ink } = readableTeamFill(teamColor(team));
  return { '--plate-fill': fill, '--plate-ink': ink } as CSSProperties;
}
