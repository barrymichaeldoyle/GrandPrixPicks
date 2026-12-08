import type { UnitSystem } from '@grandprixpicks/shared/units';
import { temperatureFigure, windFigure } from '@grandprixpicks/shared/weather';

export {
  bucketWeatherNow,
  WEATHER_NOW_BUCKET_MS,
} from '@grandprixpicks/shared/weatherNow';
export { pickForecastHour } from '@grandprixpicks/shared/weather';

/**
 * Sustained wind for a forecast hour, e.g. "NE 16 km/h": the eight-point
 * direction it blows from, and the speed. The same figure as web's
 * (`windFigure` in shared/weather), in the player's units (`useUnitSystem`).
 */
export function windLabel(
  hour: { windSpeedMps: number; windDirectionDegrees?: number },
  units: UnitSystem = 'metric',
): string {
  return windFigure(hour, units) ?? '';
}

/** A forecast hour's temperature to the degree, e.g. "21°C" or "70°F". */
export function temperatureLabel(
  hour: { temperatureC: number },
  units: UnitSystem = 'metric',
): string {
  return temperatureFigure(Math.round(hour.temperatureC), units);
}
