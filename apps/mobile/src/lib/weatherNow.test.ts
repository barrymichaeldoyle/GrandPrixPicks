import { describe, expect, it } from 'vitest';

import {
  bucketWeatherNow,
  pickForecastHour,
  temperatureLabel,
  WEATHER_NOW_BUCKET_MS,
  windLabel,
} from './weatherNow';

describe('bucketWeatherNow', () => {
  it('floors to the start of the UTC hour', () => {
    expect(bucketWeatherNow(Date.UTC(2026, 8, 10, 13, 37, 22, 450))).toBe(
      Date.UTC(2026, 8, 10, 13),
    );
  });

  it('leaves an exact hour unchanged', () => {
    const hour = Date.UTC(2026, 8, 10, 14);
    expect(bucketWeatherNow(hour)).toBe(hour);
  });

  it('gives the same key to two times inside one idle cache window', () => {
    const first = Date.UTC(2026, 8, 10, 13, 4);
    const later = first + 4 * 60 * 1_000;
    expect(later - first).toBeLessThan(WEATHER_NOW_BUCKET_MS);
    expect(bucketWeatherNow(later)).toBe(bucketWeatherNow(first));
  });
});

describe('pickForecastHour', () => {
  const hours = [
    { at: Date.UTC(2026, 8, 6, 12), forecastPeriodHours: 1 },
    { at: Date.UTC(2026, 8, 6, 13), forecastPeriodHours: 1 },
  ];

  it('returns the hour whose period covers the session start', () => {
    expect(pickForecastHour(hours, Date.UTC(2026, 8, 6, 13, 20))?.at).toBe(
      Date.UTC(2026, 8, 6, 13),
    );
  });

  it('falls back to the nearest hour when none covers the start', () => {
    expect(pickForecastHour(hours, Date.UTC(2026, 8, 6, 15, 10))?.at).toBe(
      Date.UTC(2026, 8, 6, 13),
    );
  });

  it('returns undefined when there are no hours', () => {
    expect(pickForecastHour([], Date.UTC(2026, 8, 6, 13))).toBeUndefined();
  });
});

describe('windLabel', () => {
  it('gives the direction the wind blows from and km/h', () => {
    expect(windLabel({ windSpeedMps: 4.4, windDirectionDegrees: 350 })).toBe(
      'N 16 km/h',
    );
    expect(windLabel({ windSpeedMps: 12, windDirectionDegrees: 225 })).toBe(
      'SW 43 km/h',
    );
  });

  it('leaves the direction off when the forecast has none', () => {
    expect(windLabel({ windSpeedMps: 4.4 })).toBe('16 km/h');
  });
});

describe('windLabel units', () => {
  it('gives mph for the UK and US systems', () => {
    expect(
      windLabel({ windSpeedMps: 4.4, windDirectionDegrees: 45 }, 'uk'),
    ).toBe('NE 10 mph');
    expect(windLabel({ windSpeedMps: 4.4 }, 'us')).toBe('10 mph');
  });
});

describe('temperatureLabel', () => {
  it('rounds to the degree in the chosen units', () => {
    expect(temperatureLabel({ temperatureC: 21.4 })).toBe('21°C');
    expect(temperatureLabel({ temperatureC: 21.4 }, 'uk')).toBe('21°C');
    expect(temperatureLabel({ temperatureC: 21.4 }, 'us')).toBe('70°F');
  });
});
