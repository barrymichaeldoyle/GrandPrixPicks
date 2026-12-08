import { api } from '@convex-generated/api';
import type { UnitSystem } from '@grandprixpicks/shared/units';
import {
  createContext,
  type PropsWithChildren,
  useContext,
  useEffect,
  useState,
  useSyncExternalStore,
} from 'react';

import { useViewerSession } from '@/integrations/clerk/useViewerSession';
import { useQuery } from '@/integrations/convex/query';

import { browserUnitSystem, writeUnitSystemCookie } from './unitSystem';

const UnitSystemContext = createContext<UnitSystem>('metric');

function subscribeNever() {
  return () => {};
}

/** False on the server and through hydration, true for every later render. */
function useHydrated() {
  return useSyncExternalStore(
    subscribeNever,
    () => true,
    () => false,
  );
}

/**
 * The units every weather figure on the page is written in.
 *
 * Through hydration it is exactly what the server rendered with (`ssrUnits`,
 * see `resolveServerUnitSystem`), so the HTML is never contradicted mid
 * hydrate. After that a signed-in player gets their saved choice, else their
 * browser's, and that answer is written to a cookie so the next server render
 * already has it. A signed-out visitor stays on metric, the one value the
 * edge cache can serve to everyone.
 */
export function UnitSystemProvider({
  ssrUnits,
  children,
}: PropsWithChildren<{ ssrUnits: UnitSystem }>) {
  // The root loader only answers on the server; later client navigations
  // return a placeholder that must not replace the server's value.
  const [serverUnits] = useState(ssrUnits);
  const { isSignedIn } = useViewerSession();
  const me = useQuery(api.users.me, isSignedIn ? {} : 'skip');
  const hydrated = useHydrated();

  const units: UnitSystem = !hydrated
    ? serverUnits
    : me
      ? (me.units ?? browserUnitSystem())
      : isSignedIn
        ? serverUnits
        : 'metric';

  const meLoaded = Boolean(me);
  useEffect(() => {
    if (meLoaded) {
      writeUnitSystemCookie(units);
    }
  }, [meLoaded, units]);

  return (
    <UnitSystemContext.Provider value={units}>
      {children}
    </UnitSystemContext.Provider>
  );
}

/**
 * What "browser default" resolves to here, for the settings control. Metric
 * on the server and through hydration, the browser's own answer after.
 */
export function useBrowserUnitSystem(): UnitSystem {
  return useSyncExternalStore(
    subscribeNever,
    browserUnitSystem,
    () => 'metric' as const,
  );
}

export function useUnitSystem(): UnitSystem {
  return useContext(UnitSystemContext);
}
