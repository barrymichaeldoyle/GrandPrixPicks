import { api } from '@convex-generated/api';
import type { Id } from '@convex-generated/dataModel';
import { ordinal } from '@grandprixpicks/shared/counts';
import type { ReactNode } from 'react';

import { useQuery } from '@/integrations/convex/query';

/** The viewer's weekend as one big number, and where it put them. */
export function WeekendPoints({
  raceId,
  points,
  perfectSessions,
  isFinal,
  shareSlot,
}: {
  raceId: Id<'races'>;
  points: number;
  /** Sessions where all five picks were exact. */
  perfectSessions: readonly string[];
  isFinal: boolean;
  shareSlot?: ReactNode;
}) {
  const board = useQuery(api.leaderboards.getCombinedRaceLeaderboard, {
    raceId,
  });
  const entries = board?.entries ?? [];
  const viewer = entries.find((entry) => entry.isViewer);
  const isTied =
    entries.filter((entry) => entry.rank === viewer?.rank).length > 1;

  return (
    <section
      data-testid={isFinal ? 'weekend-recap' : undefined}
      aria-label="Your weekend"
      className="flex min-h-24 flex-wrap items-center gap-x-4 gap-y-3"
    >
      <p className="text-[6.5rem] leading-[0.8] font-black tracking-[-0.05em] text-accent tabular-nums [text-shadow:0_6px_0_var(--ink)]">
        {points}
        <span className="sr-only"> pts</span>
      </p>
      <div className="text-xl leading-snug font-bold">
        {viewer ? (
          <p>
            {isTied ? 'Joint ' : ''}
            {ordinal(viewer.rank)}
            <br />
            of {entries.length}
          </p>
        ) : null}
        {perfectSessions.length > 0 ? (
          <p className="text-accent">Perfect {perfectSessions.join(' and ')}</p>
        ) : null}
      </div>
      {shareSlot ? <div className="ml-auto">{shareSlot}</div> : null}
    </section>
  );
}
