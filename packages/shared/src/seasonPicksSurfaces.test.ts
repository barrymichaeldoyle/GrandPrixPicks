import { describe, expect, it } from 'vitest';

import {
  seasonPicksBoardStatus,
  seasonPicksCardPlacement,
} from './seasonPicksSurfaces';

describe('seasonPicksCardPlacement', () => {
  const mine = { season: 2027, picks: null };
  const picked = { season: 2027, picks: { topFive: ['NOR'] } };

  it('has no card without the query answer', () => {
    expect(
      seasonPicksCardPlacement({
        mine: null,
        locked: false,
        weekendRace: null,
      }),
    ).toBeNull();
    expect(
      seasonPicksCardPlacement({
        mine: undefined,
        locked: true,
        weekendRace: null,
      }),
    ).toBeNull();
  });

  it('leads while picks are open, picked or not', () => {
    expect(
      seasonPicksCardPlacement({ mine, locked: false, weekendRace: null }),
    ).toBe('lead');
    expect(
      seasonPicksCardPlacement({
        mine: picked,
        locked: false,
        weekendRace: { season: 2026, round: 24 },
      }),
    ).toBe('lead');
  });

  it('drops out after the lock for a player who made none', () => {
    expect(
      seasonPicksCardPlacement({ mine, locked: true, weekendRace: null }),
    ).toBeNull();
  });

  it('moves the moment the clock passes the lock, before the server says so', () => {
    // The dashboard left open across the lock: the server's `isLocked` is
    // still false, the clock-based `locked` is true. A player with no picks
    // has no card, rather than a lead slot holding an empty one.
    const unpicked = { ...mine, isLocked: false };
    expect(
      seasonPicksCardPlacement({
        mine: unpicked,
        locked: false,
        weekendRace: null,
      }),
    ).toBe('lead');
    expect(
      seasonPicksCardPlacement({
        mine: unpicked,
        locked: true,
        weekendRace: null,
      }),
    ).toBeNull();
  });

  it('follows the lead card after the lock until round 1 is past', () => {
    expect(
      seasonPicksCardPlacement({
        mine: picked,
        locked: true,
        weekendRace: null,
      }),
    ).toBe('follow');
    expect(
      seasonPicksCardPlacement({
        mine: picked,
        locked: true,
        weekendRace: { season: 2027, round: 1 },
      }),
    ).toBe('follow');
    expect(
      seasonPicksCardPlacement({
        mine: picked,
        locked: true,
        weekendRace: { season: 2027, round: 2 },
      }),
    ).toBeNull();
    expect(
      seasonPicksCardPlacement({
        mine: picked,
        locked: true,
        weekendRace: { season: 2026, round: 24 },
      }),
    ).toBeNull();
  });
});

describe('seasonPicksBoardStatus', () => {
  const board = {
    season: 2027,
    hasResults: true,
    isFinal: false,
    roundsScored: 3,
    roundsTotal: 24,
  };

  it('reads the board state', () => {
    expect(seasonPicksBoardStatus({ ...board, hasResults: false })).toBe(
      'Scored from the first 2027 race',
    );
    expect(seasonPicksBoardStatus(board)).toBe(
      'As it stands after 3 of 24 rounds',
    );
    expect(seasonPicksBoardStatus({ ...board, isFinal: true })).toBe('Final');
  });
});
