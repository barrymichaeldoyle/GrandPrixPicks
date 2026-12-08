import {
  detectDeviceUnitSystem,
  type UnitSystem,
} from '@grandprixpicks/shared/units';
import { useLocales } from 'expo-localization';

import { api } from '../integrations/convex/api';
import { useQuery } from '../integrations/convex/query';
import { useMobileConfig } from '../providers/mobile-config';

/**
 * The units every weather figure is written in: the player's saved choice,
 * else what the phone's own region and measurement settings say
 * (`detectDeviceUnitSystem`). A guest gets the phone's.
 */
export function useUnitSystem(): UnitSystem {
  const { convexEnabled } = useMobileConfig();
  const me = useQuery(api.users.me, convexEnabled ? {} : 'skip');
  const device = useDeviceUnitSystem();
  return me?.units ?? device;
}

/** What "device default" resolves to on this phone. */
export function useDeviceUnitSystem(): UnitSystem {
  const [locale] = useLocales();
  return detectDeviceUnitSystem(locale);
}
