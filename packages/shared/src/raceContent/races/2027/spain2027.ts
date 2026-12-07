import type { RaceContentPiece } from '../../types';

const THE_RACE =
  'https://www.the-race.com/formula-1/madring-f1-spanish-gp-circuit-three-changes-planned-2027/';

export const spain2027: RaceContentPiece = {
  body: `## Changes after the first race

Passing was hard at the Madring in 2026, so the organisers [planned changes in three places](${THE_RACE}) for its second year. They wanted to widen the approach to the Turn 5-6 chicane so cars could fight for position there, rework the profile of Turn 13 just after La Monumental, and widen the track around Turn 20. The final details were still being agreed with the FIA, the drivers and the teams.`,
  sources: [{ label: 'The Race on the planned changes', href: THE_RACE }],
  reviewedAt: '2026-12-07',
};
