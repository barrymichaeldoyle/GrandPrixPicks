/**
 * Forecast arithmetic and figures shared by web and mobile.
 *
 * Readings arrive from MET Norway in °C, m/s and mm. Display units are the
 * player's {@link UnitSystem} (`units.ts`): a saved choice, or detected from
 * the browser or device. The TRMNL plugin has its own metric/imperial setting,
 * which reads as metric/us ({@link unitSystemForTrmnl}).
 */

import { UNIT_SETS, type UnitSystem } from './units';

export type { UnitSystem } from './units';

/** The TRMNL plugin's own units setting. */
export type MeasurementUnits = 'metric' | 'imperial';

/** TRMNL's imperial is the US system: °F, mph and inches of rain. */
export function unitSystemForTrmnl(units: MeasurementUnits): UnitSystem {
  return units === 'imperial' ? 'us' : 'metric';
}

/** The reading closest to a moment, for values that cannot be averaged. */
export function nearestHour<T extends { at: number }>(
  hours: ReadonlyArray<T>,
  at: number,
): T | null {
  return (
    [...hours].sort(
      (a, b) => Math.abs(a.at - at) - Math.abs(b.at - at) || a.at - b.at,
    )[0] ?? null
  );
}

/**
 * Hour covering `startAt`, else the nearest hour we have.
 *
 * MET hours are period windows, not exact session times. A lock a few minutes
 * outside the covering window used to hide the row even though a forecast was
 * already on the client.
 */
export function pickForecastHour<
  T extends { at: number; forecastPeriodHours: number },
>(hours: ReadonlyArray<T>, startAt: number): T | undefined {
  const covering = hours.find(
    (hour) =>
      hour.at <= startAt &&
      startAt < hour.at + hour.forecastPeriodHours * 3_600_000,
  );
  return covering ?? nearestHour(hours, startAt) ?? undefined;
}

const COMPASS_POINTS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] as const;

/**
 * The eight-point compass direction a wind blows *from*, which is how the
 * provider reports it and how a forecast is read: "a northerly" comes from the
 * north.
 */
export function windCompassPoint(degrees: number): string {
  const normalized = ((degrees % 360) + 360) % 360;
  return COMPASS_POINTS[Math.round(normalized / 45) % 8]!;
}

/** The provider speaks metres per second; a forecast is read in km/h. */
export function windKmh(mps: number): number {
  return Math.round(mps * 3.6);
}

export function temperatureFigure(
  temperatureC: number,
  units: UnitSystem = 'metric',
): string {
  if (UNIT_SETS[units].temperature === '°F') {
    return `${Math.round((temperatureC * 9) / 5 + 32)}°F`;
  }
  return `${temperatureC}°C`;
}

export function windSpeedFigure(mps: number, units: UnitSystem): string {
  return UNIT_SETS[units].speed === 'mph'
    ? `${Math.round(mps * 2.236936)} mph`
    : `${windKmh(mps)} km/h`;
}

/** A rain amount, e.g. "1.2 mm" or "0.05 in". */
export function rainfallFigure(mm: number, units: UnitSystem): string {
  return UNIT_SETS[units].rainfall === 'in'
    ? `${(mm / 25.4).toFixed(2)} in`
    : `${mm.toFixed(1)} mm`;
}

/**
 * Sustained wind with its direction, e.g. "NE 16 km/h". Null when the
 * forecast carries no wind for the window.
 */
export function windFigure(
  wind: {
    windSpeedMps?: number;
    windDirectionDegrees?: number;
  },
  units: UnitSystem = 'metric',
): string | null {
  if (wind.windSpeedMps == null) {
    return null;
  }
  const direction =
    wind.windDirectionDegrees == null
      ? ''
      : `${windCompassPoint(wind.windDirectionDegrees)} `;
  return `${direction}${windSpeedFigure(wind.windSpeedMps, units)}`;
}
