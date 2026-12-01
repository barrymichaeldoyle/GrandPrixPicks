import { describe, expect, it } from 'vitest';

import { timezoneOffsetLabel } from './timezoneOffset';

describe('timezoneOffsetLabel', () => {
  const january = new Date('2026-01-15T12:00:00Z');
  const july = new Date('2026-07-15T12:00:00Z');

  it('labels zones ahead of and behind UTC', () => {
    expect(timezoneOffsetLabel('Africa/Johannesburg', january)).toBe('GMT+2');
    expect(timezoneOffsetLabel('America/New_York', january)).toBe('GMT-5');
    expect(timezoneOffsetLabel('UTC', january)).toBe('GMT');
  });

  it('follows daylight saving', () => {
    expect(timezoneOffsetLabel('America/New_York', july)).toBe('GMT-4');
    expect(timezoneOffsetLabel('Europe/London', january)).toBe('GMT');
    expect(timezoneOffsetLabel('Europe/London', july)).toBe('GMT+1');
  });

  it('keeps the minutes of a part-hour zone', () => {
    expect(timezoneOffsetLabel('Asia/Kolkata', january)).toBe('GMT+5:30');
    expect(timezoneOffsetLabel('America/St_Johns', january)).toBe('GMT-3:30');
  });

  it('is not thrown a minute out by seconds and milliseconds', () => {
    const midMinute = new Date('2026-01-15T12:34:56.789Z');
    expect(timezoneOffsetLabel('UTC', midMinute)).toBe('GMT');
    expect(timezoneOffsetLabel('Europe/Paris', midMinute)).toBe('GMT+1');
    expect(timezoneOffsetLabel('America/New_York', midMinute)).toBe('GMT-5');
  });

  it('answers an unknown zone with nothing', () => {
    expect(timezoneOffsetLabel('Not/AZone', january)).toBe('');
  });
});
