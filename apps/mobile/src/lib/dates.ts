import type { UserDateSettings } from '@grandprixpicks/shared/dates';
import {
  formatWithSettings,
  safeFormatDate,
} from '@grandprixpicks/shared/dates';
import { getRaceTimeZoneFromSlug } from '@grandprixpicks/shared/raceTimezones';
import { useQuery } from '../integrations/convex/query';

import { api } from '../integrations/convex/api';

export type { UserDateSettings } from '@grandprixpicks/shared/dates';

/**
 * Format a race-related ISO date into "your time" + "track time" pair.
 * Settings (if provided) override the device default — used by user
 * preference (see `useUserDateFormat`).
 */
export function formatRaceDate(
  isoDate: string,
  raceSlug: string,
  settings?: UserDateSettings,
) {
  const date = new Date(isoDate);
  const raceTimeZone = getRaceTimeZoneFromSlug(raceSlug);

  return {
    local: formatWithSettings(
      date,
      { dateStyle: 'medium', timeStyle: 'short' },
      settings,
    ),
    // Corrupt saved prefs fall back to the device default rather than throw.
    track: safeFormatDate(date, settings?.locale, {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: raceTimeZone ?? 'UTC',
    }),
    trackTimeZone: raceTimeZone ?? 'UTC',
  };
}

/**
 * Read the viewer's saved timezone + locale from Convex and return formatters
 * pre-bound to them. While the query is loading, formatters use the device
 * default — never crashes, never blanks out.
 */
export function useUserDateFormat() {
  const me = useQuery(api.users.me);
  const settings: UserDateSettings = {
    timezone: me?.timezone ?? undefined,
    locale: me?.locale ?? undefined,
  };

  return {
    settings,
    formatRaceDate: (isoDate: string, raceSlug: string) =>
      formatRaceDate(isoDate, raceSlug, settings),
    /** Long form with date + time in the user's preferred zone/locale. */
    formatDateTime: (isoDate: string) =>
      formatWithSettings(
        isoDate,
        { dateStyle: 'medium', timeStyle: 'short' },
        settings,
      ),
    /** Short date for calendar rows (e.g. "Sun, May 25"). */
    formatShortDate: (isoDate: string) =>
      formatWithSettings(
        isoDate,
        { weekday: 'short', month: 'short', day: 'numeric' },
        settings,
      ),
    /** Long date with year (e.g. "May 25, 2026"). */
    formatLongDate: (isoDate: string) =>
      formatWithSettings(
        isoDate,
        { year: 'numeric', month: 'long', day: 'numeric' },
        settings,
      ),
  };
}
