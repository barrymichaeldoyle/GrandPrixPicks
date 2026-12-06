import { api } from '../integrations/convex/api';
import { useQuery } from '../integrations/convex/query';
import { useMobileConfig } from '../providers/mobile-config';
import { seasonPicksAnnounced, type SeasonPicksStatus } from './seasonPicks';
import { useIsSignedIn } from './useIsSignedIn';

/**
 * Whether season picks and default picks are announced, from the backend
 * (`seasonPicks.getSeasonPicksStatus`). See `lib/seasonPicks.ts` for why it is
 * never read from the bundle.
 *
 * Signed-in only: guests see none of these surfaces, so they ask nothing.
 * `announced` is false while the answer loads.
 */
export function useSeasonPicksStatus(): {
  status: SeasonPicksStatus | undefined;
  announced: boolean;
} {
  const { convexEnabled } = useMobileConfig();
  const isSignedIn = useIsSignedIn();
  const status = useQuery(
    api.seasonPicks.getSeasonPicksStatus,
    convexEnabled && isSignedIn ? {} : 'skip',
  );
  return {
    status,
    announced: seasonPicksAnnounced(status, isSignedIn, Date.now()),
  };
}
