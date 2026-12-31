import { Podium } from '@/components/night/Podium';
import { PodiumSlot } from '@/components/night/PodiumSlot';
import { pickMood } from '@/components/TopFivePodium';

import type { DriverRef, PickBreakdown } from './types';

interface SessionPicksGridProps {
  picks: DriverRef[];
  breakdown: PickBreakdown[] | null;
}

/** One session's Top 5 as podium blocks, with what each pick earned. */
export function SessionPicksGrid({ picks, breakdown }: SessionPicksGridProps) {
  if (picks.length === 0) {
    return null;
  }

  return (
    <Podium className="mx-auto max-w-[47.5rem]">
      {picks.map((pick, index) => {
        const points = breakdown?.find(
          (item) => item.predictedPosition === index + 1,
        )?.points;
        return (
          <PodiumSlot
            key={index}
            position={index + 1}
            driver={{
              // Still loading: the pick keeps its block.
              code: pick.code === '???' ? '' : pick.code,
              team: pick.team,
              nationality: pick.nationality,
            }}
            points={points}
            mood={points === undefined ? undefined : pickMood(points)}
          />
        );
      })}
    </Podium>
  );
}
