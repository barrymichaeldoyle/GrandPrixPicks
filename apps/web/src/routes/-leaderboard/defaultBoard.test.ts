import { expect, it } from 'vitest';
import { isFinalBoard, defaultBoard } from './options';

it('opens the season before weekend scores and after the finale', () => {
  expect(defaultBoard({}, false, false)).toBe('season');
  expect(defaultBoard({}, true, false)).toBe('weekend');
  expect(defaultBoard({}, true, true)).toBe('season');
  expect(defaultBoard({ raceId: 'finale' }, true, true)).toBe('weekend');
  expect(defaultBoard({ session: 'race' }, true, true)).toBe('weekend');
});

it('recognises the finale before and after calendar rollover', () => {
  const next = [{ status: 'upcoming' }];
  expect(
    isFinalBoard(2026, 2026, [{ status: 'finished' }, { status: 'cancelled' }]),
  ).toBe(true);
  expect(isFinalBoard(2026, 2027, next)).toBe(true);
  expect(isFinalBoard(2027, 2027, next)).toBe(false);
  expect(isFinalBoard(2027, 2027, [])).toBe(false);
});
