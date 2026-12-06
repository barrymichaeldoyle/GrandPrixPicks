/**
 * The off-season card on Home (`OffSeasonCard`), from
 * `seasonRecap.getMyOffSeasonRecap`: the same figures and labels as web's
 * `DashboardSeasonCard` (`docs/season-rollover.md`).
 */

export function offSeasonTitle(season: number, hasViewerRow: boolean): string {
  return hasViewerRow ? `Your ${season} season` : `${season} season`;
}

export function championsLabel(count: number): string {
  return count > 1 ? 'Champions' : 'Champion';
}

/** The viewer's place on the season board: "P4 of 120". */
export function seasonRankLabel(rank: number, players: number): string {
  return `P${rank} of ${players}`;
}

/**
 * The viewer's season recap page, which opens in the in-app browser as the
 * season-recap bell row does.
 */
export function seasonRecapPath(username: string, season: number): string {
  return `/p/${encodeURIComponent(username)}/season?season=${season}`;
}
