import type { UnitSystem } from '@grandprixpicks/shared/units';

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
    <SettingsSection id="regional" title="Regional">
      <div className="space-y-4">
        <p className="text-sm text-text-muted">
          Used in emails, the race calendar and race pages. The dashboard and
          race write-ups follow your browser.
        </p>

        <div className="grid grid-cols-[minmax(0,1fr)] gap-4 xl:grid-cols-2">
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
