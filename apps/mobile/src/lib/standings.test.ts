import { describe, it, expect } from 'vitest';
import { boardFloor, finalStandings, standingDetail } from './standings';

describe('final standings', () => {
  it('keeps the finished board through calendar rollover', () => {
    const next = { season: 2027, races: [{ status: 'upcoming' }] };
    expect(finalStandings(2026, next)).toBe(true);
    expect(finalStandings(2027, next)).toBe(false);
    expect(
      finalStandings(2026, {
        season: 2026,
        races: [{ status: 'finished' }, { status: 'cancelled' }],
      }),
    ).toBe(true);
    expect(finalStandings(2026, { season: 2026, races: [] })).toBe(false);
    expect(finalStandings(2026, undefined)).toBe(false);
  });
  it('reserves the title for final first places and describes gaps', () => {
    expect(standingDetail(1, 100, 100, false)).toBeNull();
    expect(standingDetail(1, 100, 100, true)).toBe('Season champion');
    expect(standingDetail(2, 99, 100, false)).toBe('1 point behind');
    expect(standingDetail(3, 91, 100, true)).toBe('9 points behind');
    expect(standingDetail(8, 25, 1259, true)).toBe('1234 points behind');
    expect(standingDetail(3, 91, undefined, true)).toBeNull();
  });
  it('starts the board a little under the last player on the page', () => {
    expect(boardFloor([])).toBe(0);
    expect(boardFloor([{ points: 700 }, { points: 600 }])).toBe(585);
    expect(boardFloor([{ points: 100 }, { points: 2 }])).toBe(0);
  });
});
