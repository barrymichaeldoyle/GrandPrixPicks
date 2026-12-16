import {
  getCircuitPieceForRace,
  getRaceNotes,
} from '@grandprixpicks/shared/raceContent';

/**
 * What the sitemap needs to know about a race weekend page's writing. Apart
 * from `raceWeekendPage.ts` because both read every circuit piece, and that
 * file is imported by the race route's `head`, which ships in the client's
 * first download. The route itself takes the same answer from its loader
 * (`circuitContent.piece`, `lib/circuitContent.ts`).
 */

/**
 * Whether a weekend page asks to be indexed: only once its circuit piece has
 * been reviewed. Before that the page is a schedule and an empty results
 * table, the thin templated page the SEO policy exists to keep out of search.
 */
export function isWeekendPageIndexable(raceSlug: string): boolean {
  return getCircuitPieceForRace(raceSlug) !== null;
}

/**
 * When a weekend page's hand-written content was last reviewed (circuit piece
 * or weekend notes, whichever is later), in ms, or null when it has none.
 * The sitemap takes the later of this and the last session run.
 */
export function weekendContentReviewedAt(raceSlug: string): number | null {
  const dates = [getCircuitPieceForRace(raceSlug), getRaceNotes(raceSlug)]
    .map((piece) => piece?.reviewedAt)
    .filter((date): date is string => Boolean(date))
    .map((date) => Date.parse(`${date}T00:00:00Z`));
  return dates.length > 0 ? Math.max(...dates) : null;
}
