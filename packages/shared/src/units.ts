/**
 * The units a player reads measurements in, shared by web, mobile and the
 * backend validator.
 *
 * Three systems rather than two, because the UK reads temperatures in °C and
 * wind in mph. Rain follows the US/metric split: the UK reports it in mm.
 *
 * A player who has not chosen one gets {@link detectUnitSystem} (web, from the
 * browser's language tag) or {@link detectDeviceUnitSystem} (mobile, from the
 * device's measurement settings).
 */

export type UnitSystem = 'metric' | 'uk' | 'us';

export const UNIT_SYSTEMS = [
  'metric',
  'uk',
  'us',
] as const satisfies ReadonlyArray<UnitSystem>;

export type UnitSet = {
  temperature: '°C' | '°F';
  speed: 'km/h' | 'mph';
  rainfall: 'mm' | 'in';
};

export const UNIT_SETS: Record<UnitSystem, UnitSet> = {
  metric: { temperature: '°C', speed: 'km/h', rainfall: 'mm' },
  uk: { temperature: '°C', speed: 'mph', rainfall: 'mm' },
  us: { temperature: '°F', speed: 'mph', rainfall: 'in' },
};

/** The settings label for a system, e.g. "°C · mph". */
export function unitSystemLabel(system: UnitSystem): string {
  const units = UNIT_SETS[system];
  return `${units.temperature} · ${units.speed}`;
}

export function isUnitSystem(value: unknown): value is UnitSystem {
  return (UNIT_SYSTEMS as ReadonlyArray<unknown>).includes(value);
}

/** Regions that read °F and mph: the US, Liberia and Myanmar. */
const US_REGIONS = new Set(['US', 'LR', 'MM']);
/** The UK and the Crown Dependencies, which sign roads in mph. */
const UK_REGIONS = new Set(['GB', 'IM', 'JE', 'GG']);

function systemForRegion(region: string): UnitSystem {
  const code = region.toUpperCase();
  if (US_REGIONS.has(code)) {
    return 'us';
  }
  if (UK_REGIONS.has(code)) {
    return 'uk';
  }
  return 'metric';
}

/**
 * The region subtag of a BCP 47 tag ("en-US" → "US", "zh-Hant-TW" → "TW",
 * "es-419" → "419"), or null when the tag names only a language.
 */
function regionOfTag(tag: string): string | null {
  const [, ...rest] = tag.split(/[-_]/);
  for (const subtag of rest) {
    if (/^[A-Za-z]{2}$/.test(subtag) || /^\d{3}$/.test(subtag)) {
      return subtag;
    }
    // A script (4 letters) can sit between language and region; anything
    // else is a variant or extension, after which no region follows.
    if (!/^[A-Za-z]{4}$/.test(subtag)) {
      return null;
    }
  }
  return null;
}

/**
 * The default system for a locale tag ("en-US") or a bare upper-case region
 * code ("GB"). A tag without a region ("en"), an empty value or anything
 * unparseable reads as metric, which is what most of the world uses.
 *
 * A bare value must be upper case to count as a region, because "my" is
 * Burmese and "MY" is Malaysia.
 */
export function detectUnitSystem(
  localeOrRegion: string | null | undefined,
): UnitSystem {
  const value = localeOrRegion?.trim();
  if (!value) {
    return 'metric';
  }
  if (/^[A-Z]{2}$/.test(value)) {
    return systemForRegion(value);
  }
  const region = regionOfTag(value);
  return region ? systemForRegion(region) : 'metric';
}

/**
 * The default system from a phone's own settings, shaped like
 * expo-localization's `Locale`.
 *
 * `measurementSystem` is what the player set (iOS reports "uk" for the UK
 * mix). When the platform does not report one, a °F temperature unit means the
 * US system, and otherwise the region decides; a region that would say US is
 * overruled by an explicit °C.
 */
export function detectDeviceUnitSystem(
  locale:
    | {
        measurementSystem?: 'metric' | 'us' | 'uk' | null;
        temperatureUnit?: 'celsius' | 'fahrenheit' | null;
        regionCode?: string | null;
        languageTag?: string | null;
      }
    | null
    | undefined,
): UnitSystem {
  if (!locale) {
    return 'metric';
  }
  switch (locale.measurementSystem) {
    case 'us':
      return 'us';
    case 'uk':
      return 'uk';
    case 'metric':
      return 'metric';
    default:
      break;
  }
  if (locale.temperatureUnit === 'fahrenheit') {
    return 'us';
  }
  const fromRegion = locale.regionCode
    ? systemForRegion(locale.regionCode)
    : detectUnitSystem(locale.languageTag);
  if (fromRegion === 'us' && locale.temperatureUnit === 'celsius') {
    return 'metric';
  }
  return fromRegion;
}
