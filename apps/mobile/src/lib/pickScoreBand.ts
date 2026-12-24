import type { ScoreBand } from '@grandprixpicks/shared/scoring';
import { scoreBand } from '@grandprixpicks/shared/scoring';

const SCORE_BAND_CLASS: Record<ScoreBand, string> = {
  exact: 'text-result-exact',
  near: 'text-result-near',
  top5: 'text-result-top5',
  miss: 'text-muted',
};

export function pickScoreBandClass(points?: number): string {
  return points === undefined
    ? 'text-muted'
    : SCORE_BAND_CLASS[scoreBand(points)];
}
