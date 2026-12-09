import { TEAMMATE_PAIRINGS_2027 } from '@grandprixpicks/shared/teams';
import { describe, expect, it } from 'vitest';

import { LINE_UP_2027, lineUpByFinish2026 } from './lineUp2027';

describe('LINE_UP_2027', () => {
  // The page and the game's 2027 grid are written by hand in two places, so
  // a seat change made in one has to fail here until it is made in the other.
  it('seats the same drivers as the declared 2027 grid', () => {
    const page = LINE_UP_2027.map(({ team, seats }) => [
      team,
      seats.map((seat) => seat.code).sort(),
    ]);
    const grid = TEAMMATE_PAIRINGS_2027.map(
      ({ team, driver1Code, driver2Code }) => [
        team,
        [driver1Code, driver2Code].sort(),
      ],
    );
    expect(Object.fromEntries(page)).toEqual(Object.fromEntries(grid));
  });

  it('gives every driver a two-letter flag code', () => {
    for (const { seats } of LINE_UP_2027) {
      for (const seat of seats) {
        expect(seat.nationality).toMatch(/^[A-Z]{2}$/);
      }
    }
  });

  it('gives each team a distinct 2026 finish', () => {
    expect(lineUpByFinish2026().map((entry) => entry.finish2026)).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11,
    ]);
  });
});
