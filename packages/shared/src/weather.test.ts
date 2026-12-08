import { describe, expect, it } from 'vitest';

import {
  nearestHour,
  pickForecastHour,
  temperatureFigure,
  windCompassPoint,
  windFigure,
  windKmh,
  rainfallFigure,
  unitSystemForTrmnl,
  windSpeedFigure,
} from './weather';

const HOUR = 3_600_000;

describe('nearestHour', () => {
  it('returns the closest reading, the earlier one on a tie', () => {
    const hours = [{ at: 0 }, { at: 2 * HOUR }, { at: 4 * HOUR }];
    expect(nearestHour(hours, 2.4 * HOUR)).toEqual({ at: 2 * HOUR });
    expect(nearestHour(hours, 3 * HOUR)).toEqual({ at: 2 * HOUR });
    expect(nearestHour([], 0)).toBeNull();
  });
});

describe('pickForecastHour', () => {
  const hours = [
    { at: 0, forecastPeriodHours: 1 },
    { at: HOUR, forecastPeriodHours: 6 },
  ];

  it('prefers the period covering the moment', () => {
    expect(pickForecastHour(hours, 5 * HOUR)).toBe(hours[1]);
  });

  it('falls back to the nearest hour outside every period', () => {
    expect(pickForecastHour(hours, 9 * HOUR)).toBe(hours[1]);
    expect(pickForecastHour(hours, -HOUR)).toBe(hours[0]);
  });

  it('returns undefined with no hours', () => {
    expect(pickForecastHour([], 0)).toBeUndefined();
  });
});

describe('wind and temperature figures', () => {
  it('names the direction the wind blows from', () => {
    expect(windCompassPoint(0)).toBe('N');
    expect(windCompassPoint(44)).toBe('NE');
    expect(windCompassPoint(-90)).toBe('W');
    expect(windCompassPoint(350)).toBe('N');
    expect(windCompassPoint(200)).toBe('S');
  });

  it('converts m/s to km/h', () => {
    expect(windKmh(4.4)).toBe(16);
  });

  it('formats sustained wind in either unit', () => {
    expect(windFigure({ windSpeedMps: 4.4, windDirectionDegrees: 45 })).toBe(
      'NE 16 km/h',
    );
    expect(windFigure({ windSpeedMps: 4.4 })).toBe('16 km/h');
    expect(
      windFigure({ windSpeedMps: 4.4, windDirectionDegrees: 45 }, 'us'),
    ).toBe('NE 10 mph');
    expect(windFigure({})).toBeNull();
  });

  it('formats temperature in either unit', () => {
    expect(temperatureFigure(21)).toBe('21°C');
    expect(temperatureFigure(21, 'us')).toBe('70°F');
  });
});

describe('unit systems', () => {
  it('reads the UK as °C with mph', () => {
    expect(temperatureFigure(21, 'uk')).toBe('21°C');
    expect(windSpeedFigure(4.4, 'uk')).toBe('10 mph');
    expect(rainfallFigure(1.24, 'uk')).toBe('1.2 mm');
  });

  it('reads rain in inches only for the US', () => {
    expect(rainfallFigure(2.54, 'us')).toBe('0.10 in');
    expect(rainfallFigure(2.54, 'metric')).toBe('2.5 mm');
  });

  it("maps TRMNL's setting onto metric and us", () => {
    expect(unitSystemForTrmnl('imperial')).toBe('us');
    expect(unitSystemForTrmnl('metric')).toBe('metric');
  });
});
