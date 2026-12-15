import type { Id } from '@convex-generated/dataModel';

/**
 * Season picks a signed-out visitor made on the landing page, kept in
 * `localStorage` until they sign in (`GuestSeasonPicks`), then saved by
 * `PendingPickSubmitter`. The same try-before-signup handoff as the weekend
 * drafts in `predictionDrafts.ts`, under a key of its own: a season pick has
 * no race, so it cannot use their `gpp:web:<kind>:<raceId>:<session>` shape.
 *
 * Players will have drafts saved in this shape: changing it strands them.
 */
export type WebSeasonPicksDraft = {
  topFive: Id<'drivers'>[];
  teammatePicks: { team: string; driverId: Id<'drivers'> }[];
  updatedAt: string;
};

const SEASON_PICKS_DRAFT_KEY_PATTERN = /^gpp:web:season-picks:(\d{4})$/;

export function seasonPicksDraftKey(season: number): string {
  return `gpp:web:season-picks:${season}`;
}

/** The season a draft key names, or null when it is not a season-picks key. */
export function parseSeasonPicksDraftKey(key: string): number | null {
  const match = SEASON_PICKS_DRAFT_KEY_PATTERN.exec(key);
  return match ? Number(match[1]) : null;
}
