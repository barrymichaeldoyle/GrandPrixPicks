import { DefaultPicksSettings } from '../components/settings/DefaultPicksSettings';
import { READABLE_COLUMN } from '../lib/layout';
import { Ionicons } from '../components/ui/Ionicons';
import { useMutation } from 'convex/react';
import { useQuery } from '../integrations/convex/query';
import Constants from 'expo-constants';
import * as Haptics from 'expo-haptics';
import { getDeviceTimeZone } from '@grandprixpicks/shared/dates';
import {
  UNIT_SYSTEMS,
  unitSystemLabel,
  type UnitSystem,
} from '@grandprixpicks/shared/units';
import { Children, useEffect, useState } from 'react';
import { Alert, Platform } from 'react-native';

import { SignedOutState } from '../components/SignedOutState';
import { TimezonePickerModal } from '../components/settings/TimezonePickerModal';
import { UsernameField } from '../components/settings/UsernameField';
import { LoadingScreen } from '../components/ui/LoadingScreen';
import { useDeleteAccount } from '../hooks/useDeleteAccount';
import { useDeviceUnitSystem } from '../hooks/useUnitSystem';
import { useSignOutWithCleanup } from '../hooks/useSignOutWithCleanup';
import { api } from '../integrations/convex/api';
import {
  captureAnalyticsEvent,
  getAnalyticsConsent,
  loadAnalyticsConsent,
  setAnalyticsConsent,
  subscribeToAnalyticsConsent,
} from '../lib/analytics';
import { obtainExpoPushToken } from '../lib/pushRegistration';
import { usePushPermission } from '../lib/usePushPermission';
import { useMobileConfig } from '../providers/mobile-config';
import { useToast } from '../providers/ToastProvider';
import { colors } from '../theme/tokens';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  Switch,
  Text,
  TextInput,
  View,
} from '../tw';
import { userFacingMessage } from '../lib/userFacingError';
import {
  isObjectionableName,
  NAME_REJECTED_MESSAGE,
} from '@grandprixpicks/shared/nameFilter';

type NotificationKey =
  | 'pushPredictionReminders'
  | 'pushPredictionLockReminders'
  | 'pushResults'
  | 'pushSessionLocked'
  | 'pushSeasonUpdates'
  | 'notificationQuietHours'
  | 'emailResults'
  | 'emailSeasonUpdates';
type ChoiceKey = 'emailReminderMode' | 'newsPushPreference';
type Channel = 'Push' | 'Email';

/** Same groups, labels and order as the web `NotificationsSection`. */
const NOTIFICATION_GROUPS: ReadonlyArray<{
  title: string;
  note?: string;
  rows: ReadonlyArray<
    | { kind: 'toggle'; key: NotificationKey; label: string; channel: Channel }
    | { kind: 'choice'; key: ChoiceKey; label: string; channel: Channel }
  >;
}> = [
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
        kind: 'choice',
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
        kind: 'choice',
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

const CHOICES = {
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

/** What `users.me` resolves when it is still loading. */
const NOTIFICATION_DEFAULTS: Record<NotificationKey, boolean> & {
  emailReminderMode: string;
  newsPushPreference: string;
} = {
  pushPredictionReminders: true,
  pushPredictionLockReminders: true,
  pushResults: true,
  pushSessionLocked: false,
  pushSeasonUpdates: true,
  notificationQuietHours: true,
  emailResults: true,
  emailSeasonUpdates: true,
  emailReminderMode: 'when_no_push',
  newsPushPreference: 'off',
};

export function SettingsScreen() {
  const { clerkEnabled, convexEnabled } = useMobileConfig();
  const signOut = useSignOutWithCleanup();
  const deleteAccount = useDeleteAccount();
  const { showToast } = useToast();

  const me = useQuery(
    api.users.me,
    clerkEnabled && convexEnabled ? {} : 'skip',
  );
  const updateProfile = useMutation(api.users.updateProfile);
  // Every control on this screen is drawn from `users.me`, so without an
  // optimistic write a tapped Switch animates across, snaps back to the stale
  // server value on the next render, then flips again when the mutation lands.
  // Writing the change into the local `me` first keeps the control where the
  // finger left it; Convex rolls it back on its own if the mutation throws.
  const updateNotifications = useMutation(
    api.users.updateNotificationSettings,
  ).withOptimisticUpdate((store, args) => {
    const current = store.getQuery(api.users.me, {});
    if (current) {
      store.setQuery(api.users.me, {}, { ...current, ...args });
    }
  });
  const updateRegional = useMutation(
    api.users.updateRegionalSettings,
  ).withOptimisticUpdate((store, args) => {
    const current = store.getQuery(api.users.me, {});
    if (!current) {
      return;
    }
    store.setQuery(
      api.users.me,
      {},
      {
        ...current,
        ...(args.timezone !== undefined && {
          timezone: args.timezone ?? undefined,
        }),
        ...(args.locale !== undefined && { locale: args.locale ?? undefined }),
        ...(args.units !== undefined && { units: args.units ?? undefined }),
      },
    );
  });
  const saveExpoPushToken = useMutation(api.push.saveExpoPushToken);
  const pushPermission = usePushPermission();
  const pushGranted = pushPermission.status === 'granted';

  const [displayName, setDisplayName] = useState('');
  const [isEditingName, setIsEditingName] = useState(false);
  const [isSavingName, setIsSavingName] = useState(false);
  const [nameError, setNameError] = useState<string | null>(null);
  const [tzPickerOpen, setTzPickerOpen] = useState(false);
  const [isDeletingAccount, setIsDeletingAccount] = useState(false);
  const [analyticsAllowed, setAnalyticsAllowed] = useState(
    getAnalyticsConsent() === true,
  );

  const deviceTz = getDeviceTimeZone() ?? 'UTC';
  const deviceUnits = useDeviceUnitSystem();
  const currentUnits: UnitSystem = me?.units ?? deviceUnits;
  const detectedLocaleHour12 = (() => {
    try {
      return new Intl.DateTimeFormat(undefined, {
        hour: '2-digit',
      }).resolvedOptions().hour12;
    } catch {
      return false;
    }
  })();
  const defaultTimeFormat: 'en-US' | 'en-GB' = detectedLocaleHour12
    ? 'en-US'
    : 'en-GB';
  const currentTimeFormat: 'en-US' | 'en-GB' = (() => {
    if (!me?.locale) {
      return defaultTimeFormat;
    }
    if (me.locale === 'en-US' || me.locale === 'en-GB') {
      return me.locale;
    }
    try {
      return new Intl.DateTimeFormat(me.locale, {
        hour: '2-digit',
      }).resolvedOptions().hour12
        ? 'en-US'
        : 'en-GB';
    } catch {
      return 'en-GB';
    }
  })();

  useEffect(() => {
    if (me?.displayName && !isEditingName) {
      // Server profile changes refresh the draft only while it is not owned by the editor.
      // oxlint-disable-next-line react/set-state-in-effect
      setDisplayName(me.displayName);
    }
  }, [me?.displayName, isEditingName]);

  useEffect(() => {
    const unsubscribe = subscribeToAnalyticsConsent((consent) => {
      setAnalyticsAllowed(consent === true);
    });
    void loadAnalyticsConsent().then((consent) => {
      setAnalyticsAllowed(consent === true);
    });
    return unsubscribe;
  }, []);

  async function handleSaveName() {
    const trimmed = displayName.trim();
    if (trimmed.length < 1) {
      setNameError('Display name cannot be empty.');
      return;
    }
    if (isObjectionableName(trimmed)) {
      setNameError(NAME_REJECTED_MESSAGE);
      return;
    }
    setIsSavingName(true);
    setNameError(null);
    try {
      await updateProfile({ displayName: trimmed });
      setIsEditingName(false);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      showToast('Display name saved', 'success');
    } catch (err) {
      setNameError(userFacingMessage(err, 'Failed to save.'));
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    } finally {
      setIsSavingName(false);
    }
  }

  function toggleNotification(key: NotificationKey, value: boolean) {
    void Haptics.selectionAsync();
    captureAnalyticsEvent('notification_setting_changed', {
      setting: key,
      enabled: value,
    });
    updateNotifications({ [key]: value }).catch((err) => {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      showToast(userFacingMessage(err, 'Could not update setting'), 'error');
    });
  }

  function handleTimezoneSelect(tz: string | null) {
    void Haptics.selectionAsync();
    updateRegional({ timezone: tz })
      .then(() => {
        showToast('Timezone updated', 'success');
      })
      .catch((err) => {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        showToast(userFacingMessage(err, 'Could not update timezone'), 'error');
      });
  }

  function handleTimeFormatSelect(format: 'en-US' | 'en-GB') {
    if (format === currentTimeFormat) {
      return;
    }
    void Haptics.selectionAsync();
    updateRegional({ locale: format })
      .then(() => {
        showToast(
          `Time format set to ${format === 'en-US' ? '12-hour' : '24-hour'}`,
          'success',
        );
      })
      .catch((err) => {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        showToast(
          userFacingMessage(err, 'Could not update time format'),
          'error',
        );
      });
  }

  function handleUnitsSelect(units: UnitSystem | null) {
    if (units !== null && units === me?.units) {
      return;
    }
    void Haptics.selectionAsync();
    updateRegional({ units })
      .then(() => {
        showToast(
          units === null
            ? 'Units set to device default'
            : `Units set to ${unitSystemLabel(units)}`,
          'success',
        );
      })
      .catch((err) => {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        showToast(userFacingMessage(err, 'Could not update units'), 'error');
      });
  }

  function handleSignOut() {
    Alert.alert('Sign out', 'Sign out of Grand Prix Picks?', [
      { style: 'cancel', text: 'Cancel' },
      {
        style: 'destructive',
        text: 'Sign out',
        onPress: () => void signOut(),
      },
    ]);
  }

  function handleDeleteAccount() {
    Alert.alert(
      'Delete account?',
      'This permanently deletes your account, including every pick, score, league membership, and follower. This cannot be undone.',
      [
        { style: 'cancel', text: 'Cancel' },
        {
          style: 'destructive',
          text: 'Delete forever',
          onPress: () => {
            setIsDeletingAccount(true);
            deleteAccount()
              .catch((err: unknown) => {
                void Haptics.notificationAsync(
                  Haptics.NotificationFeedbackType.Error,
                );
                showToast(
                  userFacingMessage(
                    err,
                    'Could not delete your account. Please try again.',
                  ),
                  'error',
                );
              })
              .finally(() => {
                setIsDeletingAccount(false);
              });
          },
        },
      ],
    );
  }

  if (me === undefined && clerkEnabled && convexEnabled) {
    return <LoadingScreen />;
  }

  // `users.me` is null for a reader with no identity. Before the tabs were
  // ungated that could not happen here; now it can, and falling through
  // rendered the whole form against placeholder values: a name of "—" and
  // notification toggles defaulting to on, every one of which would have
  // failed to save. A settings screen that appears to work and does not is
  // worse than one that says it needs an account.
  if (me === null) {
    return (
      <SignedOutState
        behind={[
          'Your display name and username, used wherever you appear',
          'Which results and reminders reach you, by email and by push',
          'Your timezone, so lock times read in your own clock',
        ]}
        description="Settings are tied to your account: how you appear to other players, and what the app is allowed to send you."
        eyebrow="Settings"
        title="Make the app yours"
      />
    );
  }

  return (
    <ScrollView
      className="flex-1 bg-page"
      contentContainerClassName="gap-[26px] px-4 pb-8 pt-3"
      contentContainerStyle={READABLE_COLUMN}
      // Save and Cancel sit beside the display name field. Without this the
      // first tap on either only put the keyboard away.
      keyboardShouldPersistTaps="handled"
    >
      {/* Profile */}
      <SettingsSection title="Profile">
        <View className="gap-1.5">
          <Text className="text-muted text-xs font-medium">Display name</Text>
          {isEditingName ? (
            <View className="flex-row items-center gap-2">
              <TextInput
                autoFocus
                editable={!isSavingName}
                maxLength={50}
                onChangeText={(v) => {
                  setDisplayName(v);
                  setNameError(null);
                }}
                placeholder="Your name"
                placeholderTextColor={colors.textMuted}
                className="text-foreground flex-1 rounded-md border border-border bg-surface-elevated px-3 py-2 text-[15px]"
                value={displayName}
              />
              <Pressable
                accessibilityRole="button"
                disabled={isSavingName}
                onPress={() => {
                  setIsEditingName(false);
                  setDisplayName(me?.displayName ?? '');
                  setNameError(null);
                }}
                className="items-center rounded-md border border-border px-3 py-2"
              >
                <Text className="text-foreground text-[13px] font-bold">
                  Cancel
                </Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                disabled={isSavingName}
                onPress={() => void handleSaveName()}
                className="items-center rounded-md bg-button-accent px-3 py-2"
              >
                {isSavingName ? (
                  <ActivityIndicator color={colors.text} size="small" />
                ) : (
                  <Text className="text-[13px] font-bold text-text-on-accent">
                    Save
                  </Text>
                )}
              </Pressable>
            </View>
          ) : (
            <View className="flex-row items-center gap-2">
              <Text className="text-foreground flex-1 text-[15px] font-semibold">
                {me?.displayName ?? '—'}
              </Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => setIsEditingName(true)}
                className="items-center rounded-md border border-border px-3 py-2"
              >
                <Text className="text-foreground text-[13px] font-bold">
                  Edit
                </Text>
              </Pressable>
            </View>
          )}
          {nameError ? (
            <Text className="text-xs text-error">{nameError}</Text>
          ) : null}
          <Text className="text-muted text-xs">
            Shown on your profile and in your leagues. Leaderboards use your
            username.
          </Text>
        </View>

        <UsernameField
          username={me?.username ?? undefined}
          usernameChangedAt={me?.usernameChangedAt ?? undefined}
        />
      </SettingsSection>

      {/* Regional */}
      <SettingsSection title="Regional">
        <Pressable
          accessibilityRole="button"
          className="flex-row items-center gap-2"
          onPress={() => setTzPickerOpen(true)}
        >
          <View className="flex-1 gap-1">
            <Text className="text-muted text-xs font-medium">Timezone</Text>
            <Text className="text-foreground flex-1 text-[15px] font-semibold">
              {(me?.timezone ?? deviceTz).replace(/_/g, ' ')}
            </Text>
            {!me?.timezone ? (
              <Text className="text-muted text-xs">Using device default</Text>
            ) : null}
          </View>
          <Ionicons color={colors.textMuted} name="chevron-forward" size={16} />
        </Pressable>

        <View className="gap-1.5">
          <Text className="text-muted text-xs font-medium">Time format</Text>
          <View className="flex-row rounded-sm border border-broadcast-edge bg-broadcast-base p-[3px]">
            <Pressable
              accessibilityRole="button"
              onPress={() => handleTimeFormatSelect('en-US')}
              className={`flex-1 items-center rounded-md py-2 ${currentTimeFormat === 'en-US' ? 'bg-accent-muted' : ''}`}
            >
              <Text
                className={`text-[13px] font-bold ${currentTimeFormat === 'en-US' ? 'text-accent' : 'text-muted'}`}
              >
                12-hour
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => handleTimeFormatSelect('en-GB')}
              className={`flex-1 items-center rounded-md py-2 ${currentTimeFormat === 'en-GB' ? 'bg-accent-muted' : ''}`}
            >
              <Text
                className={`text-[13px] font-bold ${currentTimeFormat === 'en-GB' ? 'text-accent' : 'text-muted'}`}
              >
                24-hour
              </Text>
            </Pressable>
          </View>
        </View>

        <View className="gap-1.5">
          <Text className="text-muted text-xs font-medium">Units</Text>
          <View className="flex-row rounded-sm border border-broadcast-edge bg-broadcast-base p-[3px]">
            {UNIT_SYSTEMS.map((system) => (
              <Pressable
                key={system}
                accessibilityRole="button"
                accessibilityState={{ selected: currentUnits === system }}
                onPress={() => handleUnitsSelect(system)}
                className={`flex-1 items-center rounded-md py-2 ${currentUnits === system ? 'bg-accent-muted' : ''}`}
              >
                <Text
                  className={`text-[13px] font-bold ${currentUnits === system ? 'text-accent' : 'text-muted'}`}
                >
                  {unitSystemLabel(system)}
                </Text>
              </Pressable>
            ))}
          </View>
          {me?.units ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => handleUnitsSelect(null)}
            >
              <Text className="text-xs font-semibold text-accent">
                Use device default
              </Text>
            </Pressable>
          ) : (
            <Text className="text-muted text-xs">Using device default</Text>
          )}
        </View>
      </SettingsSection>

      <TimezonePickerModal
        currentValue={me?.timezone ?? undefined}
        onClose={() => setTzPickerOpen(false)}
        onSelect={handleTimezoneSelect}
        visible={tzPickerOpen}
      />

      {/* Renders nothing until season picks are announced. */}
      <DefaultPicksSettings />

      {/* Push */}
      <SettingsSection title="Push notifications">
        <PushPermissionRow
          canAskAgain={pushPermission.canAskAgain}
          onOpenSettings={pushPermission.openSystemSettings}
          onRequest={async () => {
            try {
              void Haptics.selectionAsync();
              const granted = await pushPermission.requestPermission();
              captureAnalyticsEvent('push_permission_result', {
                granted,
                source: 'settings',
              });
              if (granted) {
                const token = await obtainExpoPushToken();
                if (token) {
                  await saveExpoPushToken({ token });
                }
                void Haptics.notificationAsync(
                  Haptics.NotificationFeedbackType.Success,
                );
              }
            } catch (error) {
              console.warn('[settings] push registration failed', error);
              Alert.alert('Notifications weren’t enabled', 'Try again.');
            }
          }}
          status={pushPermission.status}
        />
      </SettingsSection>

      {NOTIFICATION_GROUPS.map((group) => (
        <SettingsSection key={group.title} title={group.title}>
          {group.note ? (
            <Text className="text-muted text-xs leading-[15px]">
              {group.note}
            </Text>
          ) : null}
          {group.rows.map((row) => {
            const disabled = row.channel === 'Push' && !pushGranted;
            if (row.kind === 'toggle') {
              return (
                <NotificationToggleRow
                  disabled={disabled}
                  help={row.channel}
                  key={row.key}
                  label={row.label}
                  onValueChange={(value) => toggleNotification(row.key, value)}
                  value={me?.[row.key] ?? NOTIFICATION_DEFAULTS[row.key]}
                />
              );
            }
            const selected = me?.[row.key] ?? NOTIFICATION_DEFAULTS[row.key];
            return (
              <View
                className={disabled ? 'opacity-50' : undefined}
                key={row.key}
              >
                <Text className="text-foreground text-sm font-semibold">
                  {row.label}
                </Text>
                <Text className="text-muted text-xs leading-[15px]">
                  {row.channel}
                </Text>
                {CHOICES[row.key].map(([value, label]) => (
                  <Pressable
                    accessibilityRole="radio"
                    accessibilityState={{
                      checked: selected === value,
                      disabled,
                    }}
                    className="flex-row items-center justify-between py-3"
                    disabled={disabled}
                    key={value}
                    onPress={() => {
                      void Haptics.selectionAsync();
                      captureAnalyticsEvent('notification_setting_changed', {
                        setting: row.key,
                        value,
                      });
                      updateNotifications({ [row.key]: value }).catch((err) =>
                        showToast(
                          userFacingMessage(err, 'Could not update setting'),
                          'error',
                        ),
                      );
                    }}
                  >
                    <Text className="text-[14px] text-text">{label}</Text>
                    <Ionicons
                      name={
                        selected === value
                          ? 'radio-button-on'
                          : 'radio-button-off'
                      }
                      size={20}
                      color={colors.accent}
                    />
                  </Pressable>
                ))}
              </View>
            );
          })}
        </SettingsSection>
      ))}

      <SettingsSection title="Privacy">
        <NotificationToggleRow
          help="Sends which screens and features you use, linked to your account, so we can improve the app. Nothing you type is sent."
          label="Product analytics"
          onValueChange={(allowed) => {
            setAnalyticsAllowed(allowed);
            void setAnalyticsConsent(allowed);
          }}
          value={analyticsAllowed}
        />
      </SettingsSection>

      {/* Account */}
      <SettingsSection title="Account">
        <Pressable
          accessibilityRole="button"
          className="flex-row items-center gap-2.5"
          hitSlop={{ top: 12, bottom: 12 }}
          onPress={handleSignOut}
        >
          <Ionicons color={colors.error} name="log-out-outline" size={18} />
          <Text className="text-[15px] font-bold text-error">Sign out</Text>
        </Pressable>
        <View className="gap-1.5">
          <Pressable
            accessibilityRole="button"
            className="flex-row items-center gap-2.5"
            disabled={isDeletingAccount}
            hitSlop={{ top: 12, bottom: 12 }}
            onPress={handleDeleteAccount}
          >
            <Ionicons color={colors.error} name="trash-outline" size={18} />
            <Text className="text-[15px] font-bold text-error">
              {isDeletingAccount ? 'Deleting account…' : 'Delete account'}
            </Text>
          </Pressable>
          <Text className="text-muted text-xs leading-[15px]">
            Permanently removes your account and all picks, scores, and
            followers. This cannot be undone.
          </Text>
        </View>
      </SettingsSection>

      <VersionFooter />
    </ScrollView>
  );
}

function VersionFooter() {
  const version = Constants.expoConfig?.version ?? '—';
  const nativeBuild =
    Platform.OS === 'ios'
      ? Constants.expoConfig?.ios?.buildNumber
      : String(Constants.expoConfig?.android?.versionCode ?? '');
  const channel = (
    Constants.expoConfig?.extra as { eas?: { channel?: string } } | undefined
  )?.eas?.channel;
  const parts = [
    `v${version}`,
    nativeBuild ? `(${nativeBuild})` : null,
    channel ? `· ${channel}` : null,
  ].filter(Boolean);
  return (
    <Text className="text-muted pt-2 text-center text-xs">
      Grand Prix Picks {parts.join(' ')}
    </Text>
  );
}

function SettingsSection({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  // Insert hairline dividers between children
  // `toArray` flattens a mapped list of rows. Without it the list counted as
  // one child and its rows sat against each other with no divider.
  const items = Children.toArray(children);
  const withDividers: React.ReactNode[] = [];
  items.forEach((child, i) => {
    if (withDividers.length > 0) {
      withDividers.push(
        <View className="my-3 h-px bg-border" key={`d-${i}`} />,
      );
    }
    withDividers.push(child);
  });
  return (
    <View className="gap-2.5">
      <Text className="pb-0.5 text-xs font-bold tracking-wider text-broadcast-muted uppercase">
        {title}
      </Text>
      <View>{withDividers}</View>
    </View>
  );
}

function NotificationToggleRow({
  label,
  help,
  value,
  onValueChange,
  disabled = false,
}: {
  label: string;
  help: string;
  value: boolean;
  onValueChange: (value: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <View
      className={`flex-row items-center justify-between gap-3 ${disabled ? 'opacity-50' : ''}`}
    >
      <View className="flex-1 gap-0.5">
        <Text className="text-foreground text-sm font-semibold">{label}</Text>
        <Text className="text-muted text-xs leading-[15px]">{help}</Text>
      </View>
      <Switch
        disabled={disabled}
        ios_backgroundColor={colors.surfaceMuted}
        onValueChange={onValueChange}
        // Dark on the accent track, as every accent button's label is. A lime
        // thumb on the lime track read as a switch that was disabled.
        thumbColor={value ? colors.textOnAccent : colors.text}
        trackColor={{ false: colors.surfaceMuted, true: colors.buttonAccent }}
        value={value}
      />
    </View>
  );
}

function PushPermissionRow({
  status,
  canAskAgain,
  onRequest,
  onOpenSettings,
}: {
  status: 'loading' | 'granted' | 'denied' | 'undetermined';
  canAskAgain: boolean;
  onRequest: () => void;
  onOpenSettings: () => void;
}) {
  if (status === 'loading' || status === 'granted') {
    return (
      <View className="flex-row items-center gap-3">
        <View className="flex-1 gap-0.5">
          <Text className="text-foreground text-sm font-semibold">
            System permission
          </Text>
          <Text className="text-muted text-xs leading-[15px]">
            {status === 'loading' ? 'Checking…' : 'Granted'}
          </Text>
        </View>
        {status === 'granted' ? (
          <View className="flex-row items-center gap-1 rounded-full border border-success/35 bg-success-muted px-2 py-[3px]">
            <Ionicons
              color={colors.success}
              name="checkmark-circle"
              size={14}
            />
            <Text className="text-xs font-extrabold text-success">On</Text>
          </View>
        ) : null}
      </View>
    );
  }

  const isDenied = status === 'denied';
  return (
    <View className="flex-row items-center gap-3">
      <View className="flex-1 gap-0.5">
        <Text className="text-foreground text-sm font-semibold">
          System permission
        </Text>
        <Text className="text-muted text-xs leading-[15px]">
          {isDenied
            ? `Push notifications are disabled in ${
                Platform.OS === 'ios' ? 'iOS' : 'Android'
              } settings.`
            : 'Allow Grand Prix Picks to send push notifications.'}
        </Text>
      </View>
      <Pressable
        accessibilityRole="button"
        className="rounded-md bg-button-accent px-3 py-2"
        onPress={isDenied || !canAskAgain ? onOpenSettings : onRequest}
      >
        <Text className="text-[13px] font-bold text-text-on-accent">
          {isDenied || !canAskAgain ? 'Open settings' : 'Allow'}
        </Text>
      </Pressable>
    </View>
  );
}
