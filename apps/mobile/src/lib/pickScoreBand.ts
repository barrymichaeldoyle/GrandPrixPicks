import type { ScoreBand } from '@grandprixpicks/shared/scoring';
import { scoreBand } from '@grandprixpicks/shared/scoring';

/*
 * Score-band classes for a pick cell, matching web's `PickSlot` sector
 * colours. The band comes from the shared `scoreBand`; the class names stay
 * here because Tailwind only generates classes it sees written out.
 *
 * A miss is `racing-red`, not `error` (amber here) and not `result-miss`
 * (the louder red used as text).
 */
const SCORE_BAND_CLASS: Record<ScoreBand, string> = {
  exact: 'bg-result-exact',
  near: 'bg-result-near',
  top5: 'bg-result-top5',
  miss: 'bg-racing-red',
};

export function pickScoreBandClass(points?: number): string {
  return points === undefined
    ? 'bg-border'
    : SCORE_BAND_CLASS[scoreBand(points)];
}
