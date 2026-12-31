import type { WeatherTimeToggleProps } from './WeatherTimeToggle';
import { CalendarClock } from 'lucide-react';
import { useState } from 'react';

import { Button } from '@/components/Button/Button';
import type {
  buildWeatherSessions,
  RaceWeather,
} from '@/lib/weatherPresentation';

import { WeatherAttribution } from './WeatherAttribution';
import { WeekendWeatherHoursModal } from './WeekendWeatherHoursModal';

type RaceSchedule = Parameters<typeof buildWeatherSessions>[0];

/**
 * What a session row cannot carry about the weather: an alert for the hours
 * either side of the next session, the hour-by-hour forecast (a dialog, so the
 * grid gets the whole screen), and the credit the provider's licence requires.
 */
export function WeekendWeatherDetail({
  weather,
  race,
  now,
  alert,
  timeZoneLabel,
  timeZone,
  showToggle,
  showViewerTime,
  onTimeViewChange,
}: {
  weather: RaceWeather;
  race: RaceSchedule;
  now: number;
  alert: string | null;
  timeZoneLabel: string;
  timeZone: string;
  showToggle: boolean;
} & WeatherTimeToggleProps) {
  const [hoursOpen, setHoursOpen] = useState(false);
  const { isStale } = weather;

  return (
    <div className="mt-3">
      {alert ? <p className="mb-2 font-bold">{alert}</p> : null}
      {isStale ? (
        <p className="mb-2 text-sm text-error">
          This is the last forecast we could get.
        </p>
      ) : null}
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <Button
          variant="secondary"
          size="sm"
          leftIcon={CalendarClock}
          onClick={() => setHoursOpen(true)}
        >
          Hour by hour
        </Button>
        <WeatherAttribution weather={weather} now={now} />
      </div>

      <WeekendWeatherHoursModal
        open={hoursOpen}
        onClose={() => setHoursOpen(false)}
        weather={weather}
        race={race}
        now={now}
        timeZoneLabel={timeZoneLabel}
        timeZone={timeZone}
        showToggle={showToggle}
        showViewerTime={showViewerTime}
        onTimeViewChange={onTimeViewChange}
      />
    </div>
  );
}
