import { api } from '@convex-generated/api';
import { ordinal } from '@grandprixpicks/shared/counts';
import { hasProfile } from '@grandprixpicks/shared/displayName';
import { Link } from '@tanstack/react-router';
import type { FunctionReturnType } from 'convex/server';
import { ArrowRight } from 'lucide-react';

import { Podium } from '@/components/night/Podium';
import { PodiumSlot } from '@/components/night/PodiumSlot';
import { Track } from '@/components/night/Track';
import { TrackLane } from '@/components/night/TrackLane';
import { trackProgress } from '@/components/night/trackProgress';
import { RaceFlag } from '@/components/RaceFlag';
import { TopFivePodium } from '@/components/TopFivePodium';
import { getCountryCodeForRace } from '@/lib/raceCountries';
import type { RosterDriver } from '@/lib/roster';

type HistoryWeekend = FunctionReturnType<
  typeof api.predictions.getMyLatestScoredWeekend
>;

type RaceLeaderboard = FunctionReturnType<
  typeof api.leaderboards.getCombinedRaceLeaderboard
>;

type Entry = NonNullable<RaceLeaderboard>['entries'][number];

/** The scored Top 5 this section shows, in slot order. */
export type LatestTopFive = {
  sessionLabel: string;
  drivers: RosterDriver[];
  picks: { driverId: RosterDriver['_id']; points: number }[];
};

const LANES = 8;

/** The leaders, plus the viewer's own lane when they are further back. */
function lanes(entries: Entry[]): Entry[] {
  const top = entries.slice(0, LANES);
  const viewer = entries.find((entry) => entry.isViewer);
  return viewer && !top.includes(viewer)
    ? [...top.slice(0, LANES - 1), viewer]
    : top;
}

/**
 * How the viewer did last time, then how everyone else did: points, the Top 5
 * with what each pick earned, and the weekend's board as a track.
 */
export function LatestResultCard({
  weekend,
  leaderboard,
  topFive,
}: {
  weekend: HistoryWeekend | undefined;
  leaderboard: RaceLeaderboard | undefined;
  /** Undefined while loading (the blocks hold the space), null for none. */
  topFive?: LatestTopFive | null;
}) {
  // Nothing until there is a result: a player with none has nothing to miss,
  // and a placeholder that then left would move the feed.
  if (!weekend) {
    return null;
  }

  const entries =
    leaderboard?.status === 'visible' ? leaderboard.entries : undefined;
  const viewerEntry = entries?.find((entry) => entry.isViewer);
  const totalPoints = viewerEntry?.points ?? weekend.totalPoints;
  const rank = viewerEntry?.rank ?? weekend.top5Rank;
  const fieldSize = entries?.length ?? weekend.top5FieldSize;
  const joint =
    rank != null &&
    (entries?.filter((entry) => entry.rank === rank).length ?? 0) > 1;
  const countryCode = getCountryCodeForRace({ slug: weekend.raceSlug });
  const leaderPoints = entries?.[0]?.points ?? 0;

  return (
    <section
      className="space-y-6 pb-8 md:pb-4"
      aria-labelledby="latest-result-heading"
      data-testid="dashboard-latest-result"
    >
      <div className="text-center">
        <h2
          id="latest-result-heading"
          className="gpp-display-h2 flex flex-wrap items-center justify-center gap-3 text-text"
        >
          {countryCode ? (
            <RaceFlag countryCode={countryCode} size="md" />
          ) : null}
          {weekend.raceName}
        </h2>
        <p className="mt-3 text-7xl leading-none font-black tracking-tight text-accent tabular-nums [text-shadow:0_5px_0_var(--ink)]">
          {totalPoints}
          <span className="sr-only"> points</span>
        </p>
        {rank == null ? null : (
          <p className="mt-2 text-xl font-black text-text">
            {joint ? `Joint ${ordinal(rank)}` : ordinal(rank)}
            {fieldSize > 0 ? ` of ${fieldSize}` : ''}
          </p>
        )}
        {viewerEntry ? (
          <p className="mt-3 flex justify-center gap-2 text-base">
            <span className="night-chip px-3 py-1.5">
              Top 5 <b className="font-black">{viewerEntry.top5Points}</b>
            </span>
            <span className="night-chip px-3 py-1.5">
              Team-mates <b className="font-black">{viewerEntry.h2hPoints}</b>
            </span>
          </p>
        ) : null}
      </div>

      {topFive ? (
        <div>
          <h3 className="sr-only">Your {topFive.sessionLabel} Top 5</h3>
          <TopFivePodium
            picks={topFive.picks.map((pick) => pick.driverId)}
            drivers={topFive.drivers}
            points={Object.fromEntries(
              topFive.picks.map((pick) => [pick.driverId, pick.points]),
            )}
            testId="latest-result-top5"
          />
        </div>
      ) : topFive === undefined ? (
        <div
          className="mx-auto w-full max-w-[47.5rem] pt-10 sm:pt-14"
          aria-hidden
        >
          <Podium>
            {[1, 2, 3, 4, 5].map((position) => (
              <PodiumSlot key={position} position={position} />
            ))}
          </Podium>
        </div>
      ) : null}

      {entries && entries.length > 1 ? (
        <div>
          <h3 className="mb-3 text-2xl font-black text-text">Everyone</h3>
          <Track>
            {lanes(entries).map((entry) => (
              <TrackLane
                key={entry.userId}
                player={entry}
                rank={entry.rank}
                points={entry.points}
                progress={trackProgress(entry.points, leaderPoints)}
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
          </Track>
        </div>
      ) : null}

      <p className="text-center">
        <Link
          to="/races/$raceSlug"
          params={{ raceSlug: weekend.raceSlug }}
          search={{ from: 'home' }}
          className="night-link inline-flex min-h-11 items-center gap-1 text-base"
        >
          Full breakdown
          <ArrowRight className="size-4" aria-hidden />
        </Link>
      </p>
    </section>
  );
}
