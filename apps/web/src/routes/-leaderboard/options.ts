import { CalendarDays, Globe, ListOrdered, Trophy, Users } from 'lucide-react';

const TIME_SCOPE_OPTIONS = [
  { value: 'weekend', label: 'Race weekend', leftIcon: CalendarDays },
  { value: 'season', label: 'Season', leftIcon: Trophy },
] as const;

const SEASON_PICKS_SCOPE_OPTION = {
  value: 'season_picks',
  label: 'Season picks',
  leftIcon: ListOrdered,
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
  { value: 'global', label: 'Global', leftIcon: Globe },
  { value: 'following', label: 'Following', leftIcon: Users },
] as const;
