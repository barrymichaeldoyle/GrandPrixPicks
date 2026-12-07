import { Bell } from 'lucide-react';

import { Button } from '@/components/Button/Button';
import { SettingsSection } from '@/components/SettingsSection';

import { NotificationRow } from './NotificationRow';
import type { NotificationSettings } from './settingsTypes';

type ToggleKey = {
  [K in keyof NotificationSettings]: NotificationSettings[K] extends boolean
    ? K
    : never;
}[keyof NotificationSettings];

type Row =
  | { kind: 'toggle'; key: ToggleKey; label: string; channel: Channel }
  | {
      kind: 'select';
      key: 'emailReminderMode' | 'newsPushPreference';
      label: string;
      channel: Channel;
    };

type Channel = 'Push' | 'Email';

const SELECT_OPTIONS = {
  emailReminderMode: [
    ['when_no_push', 'When push isn’t set up'],
    ['always', 'Always'],
    ['off', 'Off'],
  ],
  newsPushPreference: [
    ['off', 'Off'],
    ['pick_related', 'Pick-related news only'],
    ['all', 'All selected news'],
  ],
} as const;

const GROUPS: readonly { title: string; note?: string; rows: Row[] }[] = [
  {
    title: 'Picks',
    rows: [
      {
        kind: 'toggle',
        key: 'pushPredictionReminders',
        label: 'Missing picks, a day before',
        channel: 'Push',
      },
      {
        kind: 'toggle',
        key: 'pushPredictionLockReminders',
        label: 'Missing picks, two hours before a session',
        channel: 'Push',
      },
      {
        kind: 'select',
        key: 'emailReminderMode',
        label: 'Missing picks',
        channel: 'Email',
      },
      {
        kind: 'toggle',
        key: 'pushSessionLocked',
        label: 'Session locked',
        channel: 'Push',
      },
    ],
  },
  {
    title: 'Results',
    rows: [
      {
        kind: 'toggle',
        key: 'pushResults',
        label: 'After each session',
        channel: 'Push',
      },
      {
        kind: 'toggle',
        key: 'emailResults',
        label: 'After the race',
        channel: 'Email',
      },
    ],
  },
  {
    title: 'News',
    rows: [
      {
        kind: 'select',
        key: 'newsPushPreference',
        label: 'News alerts',
        channel: 'Push',
      },
      {
        kind: 'toggle',
        key: 'notificationQuietHours',
        label: 'Hold news from 22:00 to 08:00',
        channel: 'Push',
      },
    ],
  },
  {
    title: 'Season updates',
    note: 'New seasons, season picks and when round 1 opens.',
    rows: [
      {
        kind: 'toggle',
        key: 'pushSeasonUpdates',
        label: 'Season updates',
        channel: 'Push',
      },
      {
        kind: 'toggle',
        key: 'emailSeasonUpdates',
        label: 'Season updates',
        channel: 'Email',
      },
    ],
  },
];

export function NotificationsSection({
  settings,
  isPushSupported,
  pushPermission,
  isPushSubscribed,
  isPushLoading,
  onSubscribePush,
  onUnsubscribePush,
  onUpdateSetting,
  errorMessage = null,
}: {
  settings: NotificationSettings;
  isPushSupported: boolean;
  pushPermission: NotificationPermission | 'unsupported';
  isPushSubscribed: boolean;
  isPushLoading: boolean;
  onSubscribePush: () => void;
  onUnsubscribePush: () => void;
  onUpdateSetting: (patch: Partial<NotificationSettings>) => void;
  /** Why the last change did not take, until the next one. */
  errorMessage?: string | null;
}) {
  const pushOn =
    isPushSupported && pushPermission !== 'denied' && isPushSubscribed;
  return (
    <SettingsSection
      id="notifications"
      title="Notifications"
      icon={<Bell className="h-5 w-5 text-accent" />}
    >
      <div className="space-y-6">
        {errorMessage ? (
          <p role="alert" className="text-sm text-error">
            {errorMessage}
          </p>
        ) : null}
        {isPushSupported ? (
          pushPermission === 'denied' ? (
            <p className="text-xs text-text-muted">
              Push is blocked. Allow notifications in your browser or device
              settings.
            </p>
          ) : !isPushSubscribed ? (
            <div className="flex items-center justify-between gap-4 bg-page px-3 py-3">
              <p className="text-sm text-text-muted">
                Push isn’t on for this device.
              </p>
              <Button
                size="sm"
                variant="secondary"
                onClick={onSubscribePush}
                loading={isPushLoading}
              >
                Turn on push
              </Button>
            </div>
          ) : null
        ) : null}

        {GROUPS.map((group) => {
          const rows = group.rows.filter(
            (row) => row.channel === 'Email' || pushOn,
          );
          if (rows.length === 0) {
            return null;
          }
          return (
            <NotificationGroup key={group.title} title={group.title}>
              {group.note ? (
                <p className="text-xs text-text-muted">{group.note}</p>
              ) : null}
              <div className="divide-y divide-border bg-page px-3">
                {rows.map((row) =>
                  row.kind === 'toggle' ? (
                    <NotificationRow
                      key={row.key}
                      label={row.label}
                      description={row.channel}
                      checked={settings[row.key]}
                      onChange={(value) =>
                        onUpdateSetting({ [row.key]: value })
                      }
                      loading={row.channel === 'Push' && isPushLoading}
                    />
                  ) : (
                    <SelectRow
                      key={row.key}
                      id={`notification-${row.key}`}
                      label={row.label}
                      channel={row.channel}
                      value={settings[row.key]}
                      options={SELECT_OPTIONS[row.key]}
                      disabled={row.channel === 'Push' && isPushLoading}
                      onChange={(value) =>
                        onUpdateSetting({ [row.key]: value })
                      }
                    />
                  ),
                )}
              </div>
            </NotificationGroup>
          );
        })}

        {pushOn ? (
          <div className="flex items-center justify-between gap-4 bg-page px-3 py-3">
            <p className="text-xs text-text-muted">
              Turns off push on this device only.
            </p>
            <Button
              size="sm"
              variant="secondary"
              onClick={onUnsubscribePush}
              loading={isPushLoading}
            >
              Turn off push
            </Button>
          </div>
        ) : null}
      </div>
    </SettingsSection>
  );
}

function NotificationGroup({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-2">
      <p className="text-xs font-semibold text-text-muted">{title}</p>
      {children}
    </div>
  );
}

function SelectRow({
  id,
  label,
  channel,
  value,
  options,
  disabled,
  onChange,
}: {
  id: string;
  label: string;
  channel: Channel;
  value: string;
  options: readonly (readonly [string, string])[];
  disabled: boolean;
  onChange: (value: string) => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3">
      <label htmlFor={id}>
        <span className="block text-sm font-medium text-text">{label}</span>
        <span className="block text-xs text-text-muted">{channel}</span>
      </label>
      <select
        id={id}
        className="rounded border border-border bg-page p-2 text-sm text-text pointer-coarse:text-base"
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
      >
        {options.map(([optionValue, optionLabel]) => (
          <option key={optionValue} value={optionValue}>
            {optionLabel}
          </option>
        ))}
      </select>
    </div>
  );
}
