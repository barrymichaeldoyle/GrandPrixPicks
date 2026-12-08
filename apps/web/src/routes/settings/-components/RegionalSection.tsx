import type { UnitSystem } from '@grandprixpicks/shared/units';
import { Globe } from 'lucide-react';

import { SettingsSection } from '@/components/SettingsSection';
import { TimeFormatSelect } from '@/components/TimeFormatSelect';
import { TimezoneSelect } from '@/components/TimezoneSelect';

import { UnitsSelect } from './UnitsSelect';

export function RegionalSection({
  timezone,
  locale,
  units,
  loading,
  onUpdate,
}: {
  timezone?: string;
  locale?: string;
  units?: UnitSystem;
  loading: boolean;
  onUpdate: (settings: {
    timezone?: string | null;
    locale?: string | null;
    units?: UnitSystem | null;
  }) => void;
}) {
  const displayTimezone =
    timezone ??
    (typeof Intl !== 'undefined'
      ? Intl.DateTimeFormat().resolvedOptions().timeZone
      : 'UTC');

  function handleTimezoneChange(value: string | undefined) {
    onUpdate({ timezone: value === undefined ? null : value });
  }

  function handleLocaleChange(value: string | undefined) {
    onUpdate({ locale: value === undefined ? null : value });
  }

  return (
    <SettingsSection
      id="regional"
      title="Regional"
      icon={<Globe className="h-5 w-5 text-accent" />}
    >
      <div className="space-y-4">
        <p className="text-sm text-text-muted">
          Emails, the race calendar and race pages use your timezone and time
          format. The dashboard and race write-ups follow your browser.
        </p>

        <div className="grid gap-4 md:grid-cols-2">
          {loading ? (
            <>
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="block text-sm font-medium text-text">
                    Timezone
                  </span>
                  <div className="h-3.5 w-24 animate-pulse rounded bg-surface-muted" />
                </div>
                <div className="h-10 animate-pulse rounded-sm border border-border bg-surface-muted" />
              </div>
              <div className="space-y-1.5">
                <span className="block text-sm font-medium text-text">
                  Time format
                </span>
                <div className="h-10 animate-pulse rounded-sm border border-border bg-surface-muted" />
              </div>
            </>
          ) : (
            <>
              <TimezoneSelect
                value={timezone}
                onChange={handleTimezoneChange}
              />
              <TimeFormatSelect
                value={locale}
                timezone={displayTimezone}
                onChange={handleLocaleChange}
              />
              <UnitsSelect
                value={units}
                onChange={(value) => onUpdate({ units: value })}
              />
            </>
          )}
        </div>
      </div>
    </SettingsSection>
  );
}
