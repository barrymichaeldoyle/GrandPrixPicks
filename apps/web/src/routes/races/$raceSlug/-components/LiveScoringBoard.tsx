import { api } from '@convex-generated/api';
import type { Doc, Id } from '@convex-generated/dataModel';
import { scoreTopFive } from '@grandprixpicks/shared/scoring';

import { formatPts } from '@/lib/points';
import { CodePlate } from '@/components/night/CodePlate';
import { PointsBall } from '@/components/night/PointsBall';
import { useQuery } from '@/integrations/convex/query';
import { SESSION_LABELS } from '@/lib/sessions';

type LiveSnapshot = {
  sessionType: 'sprint' | 'race';
  order: {
    driverId: Id<'drivers'>;
    position: number;
    code: string;
    displayName: string;
    team: string | null;
    number: number | null;
    nationality: string | null;
  }[];
  viewerStanding: {
    rank: number;
    topFive: number;
    h2h: number;
    weekend: number;
  } | null;
  totalPlayers: number;
  updatedAt: number;
};

type LiveScoringBoardProps = {
  race: Doc<'races'>;
  snapshot: LiveSnapshot | null | undefined;
  isSignedIn: boolean;
  topFivePicks: Id<'drivers'>[] | null | undefined;
};

export function LiveScoringBoard({
  race,
  snapshot,
  isSignedIn,
  topFivePicks,
}: LiveScoringBoardProps) {
  const matchups = useQuery(
    api.h2h.getMatchupsForSeason,
    snapshot ? { round: race.round, season: race.season } : 'skip',
  );
  const h2hPredictions = useQuery(
    api.h2h.myH2HPredictionsForRace,
    snapshot && isSignedIn ? { raceId: race._id } : 'skip',
  );

  if (!snapshot) {
    return null;
  }

  const orderByDriver = new Map(
    snapshot.order.map((entry) => [entry.driverId, entry]),
  );
  const topFive = topFivePicks
    ? scoreTopFive({
        picks: topFivePicks,
        classification: snapshot.order.map((entry) => entry.driverId),
      })
    : null;
  const selectedH2HPicks = h2hPredictions?.[snapshot.sessionType] ?? null;
  const h2hRows = (matchups ?? []).flatMap((matchup) => {
    const pickedId = selectedH2HPicks?.[matchup._id];
    if (!pickedId) {
      return [];
    }
    const pickedDriver =
      pickedId === matchup.driver1._id ? matchup.driver1 : matchup.driver2;
    const otherDriver =
      pickedId === matchup.driver1._id ? matchup.driver2 : matchup.driver1;
    const pickedPosition = orderByDriver.get(pickedId)?.position;
    const otherPosition = orderByDriver.get(otherDriver._id)?.position;
    const isAhead =
      pickedPosition !== undefined &&
      (otherPosition === undefined || pickedPosition < otherPosition);
    return [
      {
        matchup,
        pickedDriver,
        otherDriver,
        pickedPosition,
        otherPosition,
        isAhead,
      },
    ];
  });

  const standing = snapshot.viewerStanding;
  return (
    <section
      className="mt-10 md:mt-14"
      aria-labelledby="live-scoring-heading"
      data-testid="live-scoring-board"
    >
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-2">
        <div>
          <h2 id="live-scoring-heading" className="gpp-display-h2">
            {SESSION_LABELS[snapshot.sessionType]} live
          </h2>
          <p className="mt-1 font-bold text-text-muted">
            The order can still change
          </p>
        </div>
        {standing ? (
          <p className="flex items-baseline gap-3 font-black tabular-nums">
            <span className="text-4xl text-accent md:text-5xl">
              {formatPts(standing.weekend)}
            </span>
            <span className="text-xl">
              P{standing.rank} of {snapshot.totalPlayers}
            </span>
          </p>
        ) : null}
      </div>

      {!isSignedIn ? (
        <p className="mt-5 text-lg font-bold">
          Sign in to see your score live.
        </p>
      ) : !topFive && h2hRows.length === 0 ? (
        <p className="mt-5 text-lg font-bold">No picks for this session.</p>
      ) : (
        <div className="mt-5 grid gap-8 lg:grid-cols-2">
          <div className="min-w-0">
            <div className="mb-2 flex items-baseline justify-between gap-3 text-xl font-black">
              <h3>Top 5</h3>
              <span className="tabular-nums">
                {formatPts(topFive?.total ?? 0)}
              </span>
            </div>
            <ol className="space-y-2">
              {(topFive?.breakdown ?? []).map((pick) => {
                const driver = orderByDriver.get(pick.driverId);
                return (
                  <li
                    key={pick.driverId}
                    className="night-row flex items-center gap-3 px-3"
                  >
                    <span className="w-5 text-xl font-black tabular-nums">
                      <span className="sr-only">Picked P</span>
                      {pick.predictedPosition}
                    </span>
                    <CodePlate
                      code={driver?.code ?? '???'}
                      team={driver?.team}
                    />
                    <span className="flex-1 text-right font-bold text-text-muted tabular-nums">
                      {pick.actualPosition
                        ? `Now P${pick.actualPosition}`
                        : 'Not running'}
                    </span>
                    <PointsBall points={pick.points} />
                  </li>
                );
              })}
            </ol>
          </div>

          <div className="min-w-0">
            <div className="mb-2 flex items-baseline justify-between gap-3 text-xl font-black">
              <h3>Team-mate picks</h3>
              <span className="tabular-nums">
                {formatPts(standing?.h2h ?? 0)}
              </span>
            </div>
            <ul className="grid grid-cols-2 gap-2 xl:grid-cols-3">
              {h2hRows.map(
                ({
                  matchup,
                  pickedDriver,
                  otherDriver,
                  pickedPosition,
                  otherPosition,
                  isAhead,
                }) => (
                  <li
                    key={matchup._id}
                    className="night-row flex min-w-0 items-center gap-2 px-2"
                  >
                    <CodePlate
                      code={pickedDriver.code}
                      team={matchup.team}
                      size="sm"
                    />
                    <span className="min-w-0 flex-1 text-sm leading-tight font-bold text-text-muted">
                      <span className="sr-only">over </span>
                      {otherDriver.code}
                      {pickedPosition && otherPosition ? (
                        <span className="block tabular-nums">
                          P{pickedPosition}/P{otherPosition}
                        </span>
                      ) : null}
                    </span>
                    <span
                      role="img"
                      aria-label={
                        isAhead ? 'Currently ahead' : 'Currently behind'
                      }
                    >
                      <PointsBall
                        points={isAhead ? 1 : 0}
                        className="h-7! min-w-7! text-base!"
                      />
                    </span>
                  </li>
                ),
              )}
            </ul>
          </div>
        </div>
      )}
    </section>
  );
}
