import { api } from '@convex-generated/api';
import type { Id } from '@convex-generated/dataModel';
import {
  type PaintId,
  playerPaintIds,
} from '@grandprixpicks/shared/playerPaint';
import { useMutation } from 'convex/react';
import { useRef, useState } from 'react';

import { toUserFacingMessage } from '@/lib/userFacingError';

export type CarPart = 'helmet' | 'car';
export type CarColors = Record<CarPart, PaintId>;

export type CarOwner = {
  userId: string;
  helmetColor?: string | null;
  carColor?: string | null;
  accessory?: string | null;
};

/**
 * A player's two colours, saved as they are picked. The picture changes at
 * once; a failed save puts the stored colours back and says so.
 */
export function useCarColors(
  player: CarOwner,
  /** A family player's id, when the account holder is painting for them. */
  familyPlayerId?: Id<'users'>,
) {
  const save = useMutation(api.users.setMyCarColors);
  const [draft, setDraft] = useState<CarColors | null>(null);
  const [error, setError] = useState<string | null>(null);
  const latest = useRef(0);
  const colors = draft ?? playerPaintIds(player.userId, player);

  function paint(part: CarPart, color: PaintId) {
    if (colors[part] === color) {
      return;
    }
    const next = { ...colors, [part]: color };
    const attempt = ++latest.current;
    setDraft(next);
    setError(null);
    save({
      helmetColor: next.helmet,
      carColor: next.car,
      ...(familyPlayerId ? { playerId: familyPlayerId } : {}),
    })
      .catch((cause: unknown) => {
        if (attempt === latest.current) {
          setError(
            toUserFacingMessage(cause, 'That colour wasn’t saved. Try again.'),
          );
        }
      })
      .finally(() => {
        // Only the last pick settles the picture: an earlier save finishing
        // must not flash its colours back over a newer one.
        if (attempt === latest.current) {
          setDraft(null);
        }
      });
  }

  return { colors, paint, error };
}
