import { describe, expect, it } from 'vitest';

import {
  detectDeviceUnitSystem,
  detectUnitSystem,
  isUnitSystem,
  unitSystemLabel,
} from './units';

describe('detectUnitSystem', () => {
  it('reads the region from a locale tag', () => {
    expect(detectUnitSystem('en-US')).toBe('us');
    expect(detectUnitSystem('en_LR')).toBe('us');
    expect(detectUnitSystem('my-MM')).toBe('us');
    expect(detectUnitSystem('en-GB')).toBe('uk');
    expect(detectUnitSystem('en-IM')).toBe('uk');
    expect(detectUnitSystem('en-AU')).toBe('metric');
    expect(detectUnitSystem('de-DE')).toBe('metric');
    expect(detectUnitSystem('es-419')).toBe('metric');
  });

  it('skips a script subtag to reach the region', () => {
    expect(detectUnitSystem('zh-Hant-TW')).toBe('metric');
    expect(detectUnitSystem('en-Latn-US')).toBe('us');
  });

  it('takes a bare region only in upper case', () => {
    expect(detectUnitSystem('US')).toBe('us');
    expect(detectUnitSystem('GB')).toBe('uk');
    expect(detectUnitSystem('MY')).toBe('metric');
    // Burmese, with no region: not Myanmar.
    expect(detectUnitSystem('my')).toBe('metric');
  });

  it('defaults to metric with no region', () => {
    expect(detectUnitSystem('en')).toBe('metric');
    expect(detectUnitSystem('')).toBe('metric');
    expect(detectUnitSystem(null)).toBe('metric');
    expect(detectUnitSystem(undefined)).toBe('metric');
    expect(detectUnitSystem('en-u-ca-gregory')).toBe('metric');
  });
});

describe('detectDeviceUnitSystem', () => {
  it('follows the measurement system the device reports', () => {
    expect(detectDeviceUnitSystem({ measurementSystem: 'us' })).toBe('us');
    expect(detectDeviceUnitSystem({ measurementSystem: 'uk' })).toBe('uk');
    expect(
      detectDeviceUnitSystem({ measurementSystem: 'metric', regionCode: 'US' }),
    ).toBe('metric');
  });

  it('falls back to the temperature unit, then the region', () => {
    expect(
      detectDeviceUnitSystem({
        measurementSystem: null,
        temperatureUnit: 'fahrenheit',
        regionCode: 'DE',
      }),
    ).toBe('us');
    expect(
      detectDeviceUnitSystem({ measurementSystem: null, regionCode: 'GB' }),
    ).toBe('uk');
    expect(
      detectDeviceUnitSystem({ measurementSystem: null, languageTag: 'en-US' }),
    ).toBe('us');
    expect(
      detectDeviceUnitSystem({
        measurementSystem: null,
        temperatureUnit: 'celsius',
        regionCode: 'US',
      }),
    ).toBe('metric');
  });

  it('defaults to metric with nothing to go on', () => {
    expect(detectDeviceUnitSystem(undefined)).toBe('metric');
    expect(detectDeviceUnitSystem({})).toBe('metric');
  });
});

describe('unit system helpers', () => {
  it('labels each system by its temperature and speed', () => {
    expect(unitSystemLabel('metric')).toBe('°C · km/h');
    expect(unitSystemLabel('uk')).toBe('°C · mph');
    expect(unitSystemLabel('us')).toBe('°F · mph');
  });

  it('recognises stored values', () => {
    expect(isUnitSystem('uk')).toBe(true);
    expect(isUnitSystem('imperial')).toBe(false);
    expect(isUnitSystem(null)).toBe(false);
  });
});
