/**
 * A player's season recap page (`/p/:username/season`). With a season it
 * names that one; without, the page shows the latest. The username is
 * encoded, so every caller (web, mobile, emails, the bell) builds the same
 * path.
 */
export function seasonRecapPath(username: string, season?: number): string {
  const path = `/p/${encodeURIComponent(username)}/season`;
  return season === undefined ? path : `${path}?season=${season}`;
}
