import { api } from '@convex-generated/api';
import { createFileRoute, redirect } from '@tanstack/react-router';

import { hasWeekendPage, resolveRaceAlias } from '@/lib/raceWeekendPage';
import { routeQuery } from '@/lib/routeQuery';

/**
 * Circuit pages are gone. See `circuits/index.tsx` for why.
 *
 * The target is the circuit's current race weekend page, the one that carries
 * the circuit piece, matched the way `/races/<alias>` is. A circuit with no
 * weekend page on the calendar goes to the calendar.
 */
export const Route = createFileRoute('/circuits/$circuitSlug')({
  loader: async ({ context, params }) => {
    const races = await context.queryClient.ensureQueryData(
      routeQuery(api.races.listRaces, {}),
    );
    const target = resolveRaceAlias(
      params.circuitSlug,
      races.filter((race) => hasWeekendPage(race)),
    );
    throw target
      ? redirect({
          to: '/races/$raceSlug',
          params: { raceSlug: target },
          statusCode: 301,
        })
      : redirect({ to: '/races', statusCode: 301 });
  },
});
