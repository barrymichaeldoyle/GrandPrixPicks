import type { UnitSystem } from '@grandprixpicks/shared/units';
import { createServerFn } from '@tanstack/react-start';
import { getRequest } from '@tanstack/react-start/server';

import { isClerkSessionPresent } from '../../server/lib/auth';
import { resolveServerUnitSystem } from './unitSystem';

const fetchSsrUnitSystem = createServerFn({ method: 'GET' }).handler(
  async (): Promise<UnitSystem> => {
    try {
      const request = getRequest();
      return resolveServerUnitSystem({
        isSignedIn: await isClerkSessionPresent(request),
        cookieHeader: request.headers.get('cookie'),
        acceptLanguage: request.headers.get('accept-language'),
      });
    } catch {
      return 'metric';
    }
  },
);

/**
 * The root loader's units for the server render (`resolveServerUnitSystem`).
 *
 * Only the server's answer is ever read: `UnitSystemProvider` uses it through
 * hydration and its own resolution after. A client navigation therefore skips
 * the request rather than paying a round trip for a value nothing reads.
 */
export async function loadSsrUnitSystem(): Promise<UnitSystem> {
  if (typeof window !== 'undefined') {
    return 'metric';
  }
  try {
    return await fetchSsrUnitSystem();
  } catch {
    return 'metric';
  }
}
