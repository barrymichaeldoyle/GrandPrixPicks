import { act, useEffect } from 'react';
import type { Root } from 'react-dom/client';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  formatCalendarDate,
  formatDate,
  formatDateLong,
  formatDateTime,
  formatInTimeZone,
  formatMonthDay,
  formatSessionClockTime,
  formatTime,
  useCountdown,
  useMinuteCountdown,
} from './date';

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

function withMockedNow<T>(now: number, run: () => T): T {
  const spy = vi.spyOn(Date, 'now').mockReturnValue(now);
  try {
    return run();
  } finally {
    spy.mockRestore();
  }
}

function renderUseCountdown(timestamp: number) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root: Root = createRoot(container);
  let latest: string | null = null;

  function TestHarness() {
    const value = useCountdown(timestamp);
    useEffect(() => {
      latest = value;
    }, [value]);
    return null;
  }

  act(() => {
    root.render(<TestHarness />);
  });

  return {
    getLatest: () => latest,
    unmount: () => {
      act(() => {
        root.unmount();
      });
      container.remove();
    },
  };
}

describe('useCountdown', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('shows Started when the timestamp is now or in the past', () => {
    withMockedNow(1_000, () => {
      const { getLatest, unmount } = renderUseCountdown(1_000);
      expect(getLatest()).toBe('Started');
      unmount();
    });

    withMockedNow(2_000, () => {
      const { getLatest, unmount } = renderUseCountdown(1_999);
      expect(getLatest()).toBe('Started');
      unmount();
    });
  });

  it('formats countdown with days when at least one day remains', () => {
    withMockedNow(1_000, () => {
      const target =
        1_000 + (2 * 24 * 60 * 60 + 3 * 60 * 60 + 4 * 60 + 5) * 1_000;
      const { getLatest, unmount } = renderUseCountdown(target);
      expect(getLatest()).toBe('02d 03h 04m');
      unmount();
    });
  });

  it('formats countdown without days under 24 hours', () => {
    withMockedNow(10_000, () => {
      const target = 10_000 + (5 * 60 * 60 + 6 * 60 + 7) * 1_000;
      const { getLatest, unmount } = renderUseCountdown(target);
      expect(getLatest()).toBe('05h 06m 07s');
      unmount();
    });
  });
});

function renderUseMinuteCountdown(timestamp: number) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root: Root = createRoot(container);
  let latest: string | null = null;

  function TestHarness() {
    const value = useMinuteCountdown(timestamp);
    useEffect(() => {
      latest = value;
    }, [value]);
    return null;
  }

  act(() => {
    root.render(<TestHarness />);
  });

  return {
    getLatest: () => latest,
    unmount: () => {
      act(() => {
        root.unmount();
      });
      container.remove();
    },
  };
}

describe('useMinuteCountdown', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('omits seconds under a day', () => {
    withMockedNow(10_000, () => {
      const target = 10_000 + (5 * 60 * 60 + 6 * 60 + 7) * 1_000;
      const { getLatest, unmount } = renderUseMinuteCountdown(target);
      expect(getLatest()).toBe('05h 06m');
      unmount();
    });
  });
});

describe('formatSessionClockTime', () => {
  it('prints weekday and clock in the named zone', () => {
    expect(
      formatSessionClockTime(
        Date.parse('2026-09-11T15:00:00Z'),
        'Europe/Madrid',
      ),
    ).toBe('Fri 17:00');
  });
});

describe('date formatting helpers', () => {
  const timestamp = 1_700_000_000_000;

  function intl(options: Intl.DateTimeFormatOptions, locale?: string) {
    return new Intl.DateTimeFormat(locale, options).format(timestamp);
  }

  it('formats each preset with its own option set', () => {
    expect(formatDate(timestamp)).toBe(
      intl({ weekday: 'short', month: 'short', day: 'numeric' }),
    );
    expect(formatTime(timestamp)).toBe(
      intl({ hour: 'numeric', minute: '2-digit' }),
    );
    expect(formatDateLong(timestamp)).toBe(
      intl({
        weekday: 'short',
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      }),
    );
    expect(formatMonthDay(timestamp)).toBe(
      intl({ month: 'short', day: 'numeric' }),
    );
    expect(formatCalendarDate(timestamp)).toBe(
      intl({ year: 'numeric', month: 'long', day: 'numeric' }),
    );
  });

  it('formats date-time exactly as toLocaleString does', () => {
    const date = new Date(timestamp);
    expect(formatDateTime(timestamp)).toBe(date.toLocaleString());
    expect(formatDateTime(timestamp, { locale: 'en-GB' })).toBe(
      date.toLocaleString('en-GB'),
    );
    expect(
      formatDateTime(timestamp, {
        locale: 'en-US',
        timezone: 'Asia/Tokyo',
      }),
    ).toBe(date.toLocaleString('en-US', { timeZone: 'Asia/Tokyo' }));
  });

  it('applies saved settings', () => {
    expect(
      formatDate(timestamp, { locale: 'en-US', timezone: 'Asia/Tokyo' }),
    ).toBe(
      new Date(timestamp).toLocaleDateString('en-US', {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
        timeZone: 'Asia/Tokyo',
      }),
    );
  });

  it('falls back to the device default for a corrupt saved zone', () => {
    // These used to throw a RangeError and take the page down with them.
    expect(formatDate(timestamp, { timezone: 'Etc/Unknown' })).toBe(
      intl({ weekday: 'short', month: 'short', day: 'numeric' }),
    );
    expect(() =>
      formatDateTime(timestamp, { timezone: 'Not/AZone' }),
    ).not.toThrow();
  });

  it('formats dates in an explicit time zone with a UTC fallback', () => {
    const timestamp = 1_700_000_000_000;

    expect(
      formatInTimeZone(timestamp, 'Australia/Melbourne', {
        weekday: 'short',
      }),
    ).toBe(
      new Intl.DateTimeFormat(undefined, {
        weekday: 'short',
        timeZone: 'Australia/Melbourne',
      }).format(timestamp),
    );

    // UTC, not the host zone, so the server and the browser agree.
    expect(
      formatInTimeZone(timestamp, 'Not/AZone', {
        weekday: 'short',
      }),
    ).toBe(
      new Intl.DateTimeFormat(undefined, {
        weekday: 'short',
        timeZone: 'UTC',
      }).format(timestamp),
    );
  });
});
