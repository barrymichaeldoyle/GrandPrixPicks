import { api } from '@convex-generated/api';
import type { Id } from '@convex-generated/dataModel';
import { hasProfile } from '@grandprixpicks/shared/displayName';
import { Link } from '@tanstack/react-router';

import { Button } from '@/components/Button/Button';
import { TrackLane } from '@/components/night/TrackLane';
import { trackProgress } from '@/components/night/trackProgress';
import { useQuery } from '@/integrations/convex/query';

/** Lanes shown here; the whole board is one button away. */
const LANES = 6;

/**
 * Everyone's weekend: the leading cars, and the viewer's own wherever it is.
 * The numbers are the leaderboard page's.
 */
export function WeekendBoard({ raceId }: { raceId: Id<'races'> }) {
  const board = useQuery(api.leaderboards.getCombinedRaceLeaderboard, {
    raceId,
  });
  if (board !== undefined && board.entries.length === 0) {
    return null;
  }
  const entries = board?.entries ?? [];
  const leading = entries.slice(0, LANES);
  const viewer = entries.find((entry) => entry.isViewer);
  const shown =
    viewer && !leading.includes(viewer) ? [...leading, viewer] : leading;
  const leader = entries[0]?.points ?? 0;

  return (
    <section
      aria-labelledby="weekend-board"
      // Room for the lanes while they load, so nothing below jumps.
      className={board === undefined ? 'min-h-[29rem] md:min-h-[31rem]' : ''}
    >
      <h2
        id="weekend-board"
        className="night-title text-[2rem] md:text-[2.75rem]"
      >
        Everyone
      </h2>
      {shown.length > 0 ? (
        <>
          <ol className="mt-4">
            {shown.map((entry) => (
              <TrackLane
                key={entry.userId}
                player={entry}
                rank={entry.rank}
                points={entry.points}
                progress={trackProgress(entry.points, leader)}
                isViewer={entry.isViewer}
                mood={entry.rank <= 3 ? 'happy' : 'ok'}
                name={
                  <>
                    {entry.displayName ?? entry.username}
                    {entry.isViewer ? (
                      <span className="sr-only"> (you)</span>
                    ) : null}
                  </>
                }
                renderRoad={
                  hasProfile(entry.username)
                    ? (road) => (
                        <Link
                          to="/p/$username"
                          params={{ username: entry.username }}
                          search={{ from: undefined, fromLabel: undefined }}
                          {...road}
                        />
                      )
                    : undefined
                }
              />
            ))}
          </ol>
          <Button asChild variant="secondary" className="mt-4 w-full">
            <Link to="/leaderboard" search={{ time: 'weekend', raceId }}>
              See all {entries.length}
            </Link>
          </Button>
        </>
      ) : null}
    </section>
  );
}
