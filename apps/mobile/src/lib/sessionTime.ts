import {
  formatWithSettings,
  type UserDateSettings,
} from '@grandprixpicks/shared/dates';

export function sessionTime(
  iso: string,
  settings: UserDateSettings,
  trackZone?: string,
) {
  const zone = trackZone ? { ...settings, timezone: trackZone } : settings;
  const date = new Date(iso);
  return {
    day: formatWithSettings(
      date,
      { weekday: 'short', day: 'numeric', month: 'short' },
      zone,
    ),
    time: formatWithSettings(
      date,
      { hour: 'numeric', minute: '2-digit' },
      zone,
    ),
  };
}
