import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  formatRelativeTime,
  formatWithSettings,
  getCountdownParts,
  getDeviceTimeZone,
  isValidTimeZone,
  safeFormatDate,
} from './dates';

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

describe('getCountdownParts', () => {
  it('returns null once the span has elapsed', () => {
    expect(getCountdownParts(0)).toBeNull();
    expect(getCountdownParts(-1)).toBeNull();
    expect(getCountdownParts(-DAY)).toBeNull();
  });

  it('decomposes a multi-day span', () => {
    const ms = 2 * DAY + 3 * HOUR + 4 * MINUTE + 5 * SECOND;
    expect(getCountdownParts(ms)).toEqual({
      days: 2,
      hours: 3,
      minutes: 4,
      seconds: 5,
    });
  });

  it('decomposes a sub-day span with zero days', () => {
    const ms = 5 * HOUR + 6 * MINUTE + 7 * SECOND;
    expect(getCountdownParts(ms)).toEqual({
      days: 0,
      hours: 5,
      minutes: 6,
      seconds: 7,
    });
  });

  it('floors partial seconds', () => {
    expect(getCountdownParts(1500)).toEqual({
      days: 0,
      hours: 0,
      minutes: 0,
      seconds: 1,
    });
  });
});

describe('formatRelativeTime', () => {
  const now = Date.parse('2026-10-25T12:00:00Z');

  it('counts up to a month, then gives the date', () => {
    expect(formatRelativeTime(now - 20_000, now)).toBe('just now');
    expect(formatRelativeTime(now - 5 * 60_000, now)).toBe('5m ago');
    expect(formatRelativeTime(now - 3 * 3_600_000, now)).toBe('3h ago');
    expect(formatRelativeTime(now - 12 * 86_400_000, now)).toBe('12d ago');
    expect(formatRelativeTime(now - 40 * 86_400_000, now)).not.toMatch(/ago$/);
  });

  it('adds the year to a date from a previous year', () => {
    expect(formatRelativeTime(Date.parse('2025-06-01T12:00:00Z'), now)).toMatch(
      /2025/,
    );
  });
});

describe('isValidTimeZone', () => {
  it('accepts IANA zones and rejects names Intl will not take', () => {
    expect(isValidTimeZone('Europe/London')).toBe(true);
    expect(isValidTimeZone('UTC')).toBe(true);
    expect(isValidTimeZone('Not/AZone')).toBe(false);
    expect(isValidTimeZone('')).toBe(false);
  });
});

describe('getDeviceTimeZone', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  function mockResolvedZone(timeZone: string) {
    vi.spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions').mockReturnValue({
      ...new Intl.DateTimeFormat('en', { timeZone: 'UTC' }).resolvedOptions(),
      timeZone,
    });
  }

  it('returns the device zone when Intl accepts it', () => {
    mockResolvedZone('Asia/Tokyo');
    expect(getDeviceTimeZone()).toBe('Asia/Tokyo');
  });

  it('returns undefined for a zone the engine reports but rejects', () => {
    // Headless Chrome reports Etc/Unknown (Sentry GRAND-PRIX-PICKS-3C).
    mockResolvedZone('Etc/Unknown');
    expect(getDeviceTimeZone()).toBeUndefined();
  });
});

describe('safeFormatDate', () => {
  const date = new Date(Date.UTC(2026, 4, 25, 13, 0));

  it('formats like Intl.DateTimeFormat for valid input', () => {
    const options: Intl.DateTimeFormatOptions = {
      hour: 'numeric',
      minute: '2-digit',
      timeZone: 'Asia/Tokyo',
    };
    expect(safeFormatDate(date, 'en-GB', options)).toBe(
      new Intl.DateTimeFormat('en-GB', options).format(date),
    );
  });

  it('falls back to the device default for a corrupt zone or locale', () => {
    const expected = new Intl.DateTimeFormat(undefined, {
      month: 'short',
      day: 'numeric',
    }).format(date);
    expect(
      safeFormatDate(date, 'en-GB', {
        month: 'short',
        day: 'numeric',
        timeZone: 'Not/AZone',
      }),
    ).toBe(expected);
    expect(
      safeFormatDate(date, 'not a locale!', { month: 'short', day: 'numeric' }),
    ).toBe(expected);
  });
});

describe('formatWithSettings', () => {
  const timestamp = Date.UTC(2026, 4, 25, 23, 30);

  it('applies the saved zone and locale', () => {
    expect(
      formatWithSettings(
        timestamp,
        { weekday: 'short', month: 'short', day: 'numeric' },
        { timezone: 'Asia/Tokyo', locale: 'en-US' },
      ),
    ).toBe('Tue, May 26');
  });

  it('uses the device zone when none is saved', () => {
    const options: Intl.DateTimeFormatOptions = {
      month: 'short',
      day: 'numeric',
    };
    expect(formatWithSettings(timestamp, options, { locale: 'en-US' })).toBe(
      new Intl.DateTimeFormat('en-US', options).format(timestamp),
    );
  });

  it('does not throw on a corrupt saved zone', () => {
    expect(() =>
      formatWithSettings(
        timestamp,
        { month: 'short' },
        { timezone: 'Etc/Unknown' },
      ),
    ).not.toThrow();
  });
});
