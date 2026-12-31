import { api } from '@convex-generated/api';
import type { FunctionReturnType } from 'convex/server';
import { useConvexAuth } from 'convex/react';

import {
  LatestResultCard,
  type LatestTopFive,
} from '@/components/dashboard/LatestResultCard';
import { useQuery } from '@/integrations/convex/query';
import { getSessionsForWeekend, SESSION_LABELS } from '@/lib/sessions';

type Weekend = NonNullable<
  FunctionReturnType<typeof api.predictions.getMyLatestScoredWeekend>
>;

/**
 * The viewer's last scored weekend. The points and the board come from the
 * page, which already reads them; this adds the Top 5 behind them, from the
 * last session of the weekend that scored. The roster is that round's own, so
 * an old result keeps the team colours it was picked in.
 */
export function DashboardLatestResult({
  weekend,
  leaderboard,
}: {
  weekend: Weekend;
  leaderboard:
    | FunctionReturnType<typeof api.leaderboards.getCombinedRaceLeaderboard>
    | undefined;
}) {
  const { isAuthenticated } = useConvexAuth();
  const scores = useQuery(
    api.results.getMyScoresForRace,
    isAuthenticated ? { raceId: weekend.raceId } : 'skip',
  );
  const race = useQuery(api.races.getRaceBySlug, { slug: weekend.raceSlug });
  const drivers = useQuery(
    api.drivers.listDrivers,
    race
      ? { round: race.round, season: race.season, includeNotRacing: true }
      : 'skip',
  );

  function latestTopFive(): LatestTopFive | null | undefined {
    if (scores === undefined || race === undefined) {
      return undefined;
    }
    const session = getSessionsForWeekend(Boolean(race?.hasSprint))
      .slice()
      .reverse()
      .find((type) => (scores?.[type]?.enrichedBreakdown.length ?? 0) > 0);
    if (!session) {
      return null;
    }
    if (drivers === undefined) {
      return undefined;
    }
    return {
      sessionLabel: SESSION_LABELS[session],
      drivers,
      picks: [...(scores?.[session]?.enrichedBreakdown ?? [])].sort(
        (a, b) => a.predictedPosition - b.predictedPosition,
      ),
    };
  }

  return (
    <LatestResultCard
      weekend={weekend}
      leaderboard={leaderboard}
      topFive={latestTopFive()}
    />
  );
}
