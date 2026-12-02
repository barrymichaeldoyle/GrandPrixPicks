import { getCircuitForRace } from '@grandprixpicks/shared/circuits';
import { getCountryCodeForRaceSlug } from '@grandprixpicks/shared/raceCountries';
import { describe, expect, it } from 'vitest';

import { CALENDAR_2027 } from './calendar2027';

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
});
