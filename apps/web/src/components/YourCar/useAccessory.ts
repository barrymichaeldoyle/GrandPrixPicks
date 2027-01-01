import { api } from '@convex-generated/api';
import type { Id } from '@convex-generated/dataModel';
import type { AccessoryId } from '@grandprixpicks/shared/accessories';
import { useMutation } from 'convex/react';
import { useRef, useState } from 'react';

import { useQuery } from '@/integrations/convex/query';
import { toUserFacingMessage } from '@/lib/userFacingError';

import type { CarOwner } from './useCarColors';

/**
 * What a player has earned and what they have on, saved as it is picked. The
 * same shape as `useCarColors`: the picture changes at once, and a failed save
 * puts the stored one back and says so.
 */
export function useAccessory(player: CarOwner, familyPlayerId?: Id<'users'>) {
  const forPlayer = familyPlayerId ? { playerId: familyPlayerId } : {};
  const owned = useQuery(api.accessories.myAccessories, forPlayer);
  const save = useMutation(api.accessories.setMyAccessory);
  // Undefined is no draft: null is a draft of taking it off.
  const [draft, setDraft] = useState<AccessoryId | null | undefined>();
  const [error, setError] = useState<string | null>(null);
  const latest = useRef(0);
  const worn = draft === undefined ? (player.accessory ?? null) : draft;

  function wear(accessory: AccessoryId | null) {
    if (worn === accessory) {
      return;
    }
    const attempt = ++latest.current;
    setDraft(accessory);
    setError(null);
    save({ accessory, ...forPlayer })
      .catch((cause: unknown) => {
        if (attempt === latest.current) {
          setError(toUserFacingMessage(cause, 'That wasn’t saved. Try again.'));
        }
      })
      .finally(() => {
        if (attempt === latest.current) {
          setDraft(undefined);
        }
      });
  }

  return { owned, worn, wear, error };
}
