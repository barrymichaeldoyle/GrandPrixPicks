import { expect, it } from 'vitest';
import { sessionTime } from './sessionTime';

it('moves the session day with the clock and respects the saved zone again when switching back', () => {
  const at = '2027-03-13T22:30:00Z';
  const settings = { locale: 'en-GB', timezone: 'Europe/London' };
  const local = sessionTime(at, settings);
  expect(local.day).toContain('Sat');
  expect(local.time).toBe('22:30');
  const track = sessionTime(at, settings, 'Asia/Bahrain');
  expect(track.day).toContain('Sun');
  expect(track.time).toMatch(/^0?1:30$/);
  expect(sessionTime(at, settings)).toEqual(local);
});
