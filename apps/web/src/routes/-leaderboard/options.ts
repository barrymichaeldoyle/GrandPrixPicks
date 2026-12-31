import { isSeasonOver } from '@/lib/seasonOver';

const TIME_SCOPE_OPTIONS = [
  { value: 'season', label: 'Season' },
  { value: 'weekend', label: 'Race weekend' },
] as const;

const SEASON_PICKS_SCOPE_OPTION = {
  value: 'season_picks',
  label: 'Season picks',
} as const;

/**
 * The board switch. The season picks board joins it only once season picks
 * are announced and locked (`seasonPicksBoardVisible`).
 */
export function timeScopeOptions(withSeasonPicks: boolean) {
  return withSeasonPicks
    ? [...TIME_SCOPE_OPTIONS, SEASON_PICKS_SCOPE_OPTION]
    : [...TIME_SCOPE_OPTIONS];
}

export const SCOPE_OPTIONS = [
  { value: 'global', label: 'Global' },
  { value: 'following', label: 'Following' },
] as const;

export function defaultBoard(
  search: { raceId?: string; session?: string },
  weekendHasScores: boolean,
  seasonComplete: boolean,
) {
  return search.raceId != null ||
    search.session != null ||
    (weekendHasScores && !seasonComplete)
    ? 'weekend'
    : 'season';
}

export function isFinalBoard(
  boardYear: number,
  calendarYear: number,
  races: readonly { status: string }[],
) {
  // Next year's calendar can arrive while the last scored season is still on display.
  return (
    boardYear < calendarYear ||
    (boardYear === calendarYear && isSeasonOver(races, null))
  );
}
