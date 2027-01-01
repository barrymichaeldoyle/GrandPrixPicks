import type { AccessoryId } from '@grandprixpicks/shared/accessories';
import { useMutation } from 'convex/react';
import * as Haptics from 'expo-haptics';
import { useRef, useState } from 'react';

import { api } from '../../integrations/convex/api';
import { useQuery } from '../../integrations/convex/query';
import { userFacingMessage } from '../../lib/userFacingError';
import { useToast } from '../../providers/ToastProvider';
import type { NightPlayer } from '../night/Helmet';

/**
 * What a player has earned and what they have on, saved as it is picked. The
 * same shape as `useCarColors`: the picture changes at once, and a failed save
 * puts the stored one back and says so.
 */
export function useAccessory(player: NightPlayer) {
  const owned = useQuery(api.accessories.myAccessories, {});
  const save = useMutation(api.accessories.setMyAccessory);
  const { showToast } = useToast();
  // Undefined is no draft: null is a draft of taking it off.
  const [draft, setDraft] = useState<AccessoryId | null | undefined>();
  const latest = useRef(0);
  const worn = draft === undefined ? (player.accessory ?? null) : draft;

  async function wear(accessory: AccessoryId | null) {
    if (worn === accessory) {
      return;
    }
    const attempt = ++latest.current;
    setDraft(accessory);
    void Haptics.selectionAsync();
    try {
      await save({ accessory });
    } catch (error) {
      if (attempt === latest.current) {
        showToast(
          userFacingMessage(error, 'That wasn’t saved. Try again.'),
          'error',
        );
      }
    }
    if (attempt === latest.current) {
      setDraft(undefined);
    }
  }

  return { owned, worn, wear };
}
