import type { PaintId } from '@grandprixpicks/shared/playerPaint';
import { playerPaintIds } from '@grandprixpicks/shared/playerPaint';
import { useMutation } from 'convex/react';
import * as Haptics from 'expo-haptics';
import { useRef, useState } from 'react';

import { api } from '../../integrations/convex/api';
import { userFacingMessage } from '../../lib/userFacingError';
import { useToast } from '../../providers/ToastProvider';
import type { NightPlayer } from '../night/Helmet';

export type CarPart = 'helmet' | 'car';

/**
 * A player's two colours, saved as they are picked. The picture changes at
 * once; a save that fails puts the stored colours back and says so.
 */
export function useCarColors(player: NightPlayer) {
  const save = useMutation(api.users.setMyCarColors);
  const { showToast } = useToast();
  const [draft, setDraft] = useState<Record<CarPart, PaintId> | null>(null);
  const latest = useRef(0);
  const paints = draft ?? playerPaintIds(player.userId, player);

  async function paint(part: CarPart, color: PaintId) {
    if (paints[part] === color) {
      return;
    }
    const next = { ...paints, [part]: color };
    const attempt = ++latest.current;
    setDraft(next);
    void Haptics.selectionAsync();
    try {
      await save({ helmetColor: next.helmet, carColor: next.car });
    } catch (error) {
      if (attempt === latest.current) {
        showToast(
          userFacingMessage(error, 'That colour wasn’t saved. Try again.'),
          'error',
        );
      }
    }
    // Only the last pick settles the picture: an earlier save finishing must
    // not flash its colours over a newer one.
    if (attempt === latest.current) {
      setDraft(null);
    }
  }

  return { paints, paint };
}
