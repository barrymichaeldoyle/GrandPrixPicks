import { describe, expect, it } from 'vitest';

import {
  DEFAULT_PICKS_FIRST_SEASON,
  defaultPicksApplyTo,
  defaultSeasonPicksSeason,
  seasonPicksLockAt,
  seasonPicksSeasons,
} from './seasonPicks';
import {
  LINEUP_SEASON,
  TEAMMATE_PAIRINGS_2027,
  currentPairings,
  declaredLineupSeasons,
  pairingsForRound,
  roundsWithSeatMoves,
} from './teams';

describe('season picks lock', () => {
  it('locks 2027 at the start of pre-season testing', () => {
    expect(seasonPicksLockAt(2027)).toBe(Date.UTC(2027, 1, 24));
    expect(seasonPicksLockAt(2026)).toBeNull();
  });

  it('defaults to the season still open, then the latest one', () => {
    expect(defaultSeasonPicksSeason(Date.UTC(2026, 11, 5))).toBe(2027);
    expect(defaultSeasonPicksSeason(Date.UTC(2027, 5, 1))).toBe(
      seasonPicksSeasons().at(-1),
    );
  });
});

describe('default picks gate', () => {
  it('leaves 2026 alone', () => {
    expect(DEFAULT_PICKS_FIRST_SEASON).toBe(2027);
    expect(defaultPicksApplyTo(2026)).toBe(false);
    expect(defaultPicksApplyTo(2027)).toBe(true);
  });
});

describe('the 2027 grid', () => {
  it('is declared as eleven teams of two, from round 1, with no swaps', () => {
    expect(declaredLineupSeasons()).toContain(2027);
    const round1 = pairingsForRound(1, 2027);
    expect(round1).toHaveLength(11);
    expect(new Set(round1.map((pairing) => pairing.team)).size).toBe(11);
    const codes = round1.flatMap((p) => [p.driver1Code, p.driver2Code]);
    expect(new Set(codes).size).toBe(22);
    expect(roundsWithSeatMoves(2027)).toEqual([]);
    expect(TEAMMATE_PAIRINGS_2027.every((p) => p.toRound === undefined)).toBe(
      true,
    );
  });

  it('is the grid the app is on, once the 2027 rounds are seeded', () => {
    // Moved on 2026-12-09 with the 2027 seed (`docs/season-rollover.md`).
    // currentPairings answers for 2027: every seat runs from round 1, where
    // 2026's Haas pairing started at round 20 with Câmara.
    expect(LINEUP_SEASON).toBe(2027);
    const haas = currentPairings().find((p) => p.team === 'Haas');
    expect(haas?.fromRound).toBe(1);
  });
});
