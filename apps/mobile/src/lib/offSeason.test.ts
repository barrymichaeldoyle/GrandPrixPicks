import { describe, expect, it } from 'vitest';

import {
  championsLabel,
  offSeasonTitle,
  seasonRankLabel,
  seasonRecapPath,
} from './offSeason';

describe('off-season card copy', () => {
  it('matches web DashboardSeasonCard', () => {
    expect(offSeasonTitle(2026, true)).toBe('Your 2026 season');
    expect(offSeasonTitle(2026, false)).toBe('2026 season');
    expect(championsLabel(1)).toBe('Champion');
    expect(championsLabel(2)).toBe('Champions');
    expect(seasonRankLabel(4, 120)).toBe('P4 of 120');
  });

  it('links the recap page for the season', () => {
    expect(seasonRecapPath('max_33', 2026)).toBe(
      '/p/max_33/season?season=2026',
    );
  });
});
