import { getCircuitForRace } from '@grandprixpicks/shared/circuits';
import { getCircuitPieceForRace } from '@grandprixpicks/shared/raceContent';
import { getCountryCodeForRaceSlug } from '@grandprixpicks/shared/raceCountries';
import { seasonPicksLockAt } from '@grandprixpicks/shared/seasonPicks';
import { NEXT_SEASON_OPENER } from '@grandprixpicks/shared/startLights';
import { describe, expect, it } from 'vitest';

import { CALENDAR_2027, TESTING_2027 } from './calendar2027';

describe('CALENDAR_2027', () => {
  // The rounds are seeded from this list (`docs/season-rollover.md`). A round
  // with no circuit has no timezone and no forecast; Türkiye had none until
  // 2026-12-02.
  it('gives every round a circuit and a flag', () => {
    const missing = CALENDAR_2027.filter(
      (round) =>
        !getCircuitForRace(`${round.slug}-2027`) ||
        !getCountryCodeForRaceSlug(`${round.slug}-2027`),
    ).map((round) => round.slug);
    expect(missing).toEqual([]);
  });

  // A race page stays `noindex` until its circuit has a reviewed piece
  // (`docs/race-weekend-page.md`), so a round without one is a page search
  // never sees.
  it('gives every round a reviewed circuit piece', () => {
    const missing = CALENDAR_2027.filter(
      (round) => !getCircuitPieceForRace(`${round.slug}-2027`),
    ).map((round) => round.slug);
    expect(missing).toEqual([]);
  });
});

describe('NEXT_SEASON_OPENER', () => {
  it('is round 1 of the published calendar, for mobile to read', () => {
    const first = CALENDAR_2027[0];
    expect(NEXT_SEASON_OPENER).toEqual({
      season: 2027,
      round: first.round,
      name: first.name,
      slug: first.slug,
      raceDate: first.raceDate,
    });
  });
});

describe('TESTING_2027', () => {
  it('starts when 2027 season picks lock, and before round 1', () => {
    expect(Date.parse(`${TESTING_2027.firstDay}T00:00:00Z`)).toBe(
      seasonPicksLockAt(2027),
    );
    expect(TESTING_2027.lastDay < CALENDAR_2027[0].raceDate).toBe(true);
  });
});
