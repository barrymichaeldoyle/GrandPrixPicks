import { SegmentedTabs } from '../components/ui/SegmentedTabs';
import { DefaultPicksSettings } from '../components/settings/DefaultPicksSettings';
import { PAIRED_COLUMNS, READABLE_COLUMN } from '../lib/layout';
import { useLayoutClass } from '../lib/useLayoutClass';
import { Ionicons } from '../components/ui/Ionicons';
import type { NavigationProp } from '@react-navigation/native';
import { useNavigation } from '@react-navigation/native';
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

import {
  nightInput,
  nightPanel,
  nightPanelRowDivider,
} from '../components/night/classes';
import { PlayerHelmet } from '../components/night/Helmet';
import { NightButton } from '../components/night/NightButton';
import { NightSwitch } from '../components/night/NightSwitch';
import { SignedOutState } from '../components/SignedOutState';
import { TimezonePickerModal } from '../components/settings/TimezonePickerModal';
import { UsernameField } from '../components/settings/UsernameField';
import { LoadingScreen } from '../components/ui/LoadingScreen';
import { NightTitle } from '../components/ui/Night';
import type { MoreStackParamList } from '../navigation/types';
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
import { Pressable, ScrollView, Text, TextInput, View } from '../tw';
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
    ['all', 'All news'],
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
  const twoColumns = useLayoutClass() === 'expanded';
  const { clerkEnabled, convexEnabled } = useMobileConfig();
  const navigation = useNavigation<NavigationProp<MoreStackParamList>>();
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
      setNameError(
        userFacingMessage(err, 'Your name wasn’t saved. Try again.'),
      );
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
      showToast(
        userFacingMessage(err, 'That setting wasn’t saved. Try again.'),
        'error',
      );
    });
  }

  function handleTimezoneSelect(tz: string | null) {
    void Haptics.selectionAsync();
    updateRegional({ timezone: tz })
      .then(() => {
        showToast('Time zone updated', 'success');
      })
      .catch((err) => {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        showToast(
          userFacingMessage(err, 'Your time zone wasn’t saved. Try again.'),
          'error',
        );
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
          userFacingMessage(err, 'Your time format wasn’t saved. Try again.'),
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
            ? 'Units now match this device'
            : `Units set to ${unitSystemLabel(units)}`,
          'success',
        );
      })
      .catch((err) => {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        showToast(
          userFacingMessage(err, 'Your units weren’t saved. Try again.'),
          'error',
        );
      });
  }

  function handleSignOut() {
    Alert.alert('Sign out?', undefined, [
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
                    'Your account wasn’t deleted. Try again.',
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
        title="Your settings"
        description="Change your name, time zone and notifications."
      />
    );
  }

  const you = (
    <>
      {/* Profile */}
      <SettingsSection title="Profile">
        {me ? (
          <Pressable
            accessibilityRole="button"
            className="min-h-[44px] flex-row items-center gap-3 active:opacity-70"
            onPress={() => navigation.navigate('YourCar')}
          >
            <PlayerHelmet player={{ ...me, userId: me._id }} size={44} />
            <Text className={`flex-1 ${rowLabel}`}>Your car</Text>
            <Ionicons
              color={colors.textMuted}
              name="chevron-forward"
              size={18}
            />
          </Pressable>
        ) : null}
        <View className="gap-1.5">
          <Text className={rowSmall}>Display name</Text>
          {isEditingName ? (
            <View className="flex-row flex-wrap items-center gap-2">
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
                className={`min-w-[140px] flex-1 ${nightInput}`}
                value={displayName}
              />
              <NightButton
                disabled={isSavingName}
                label="Cancel"
                onPress={() => {
                  setIsEditingName(false);
                  setDisplayName(me?.displayName ?? '');
                  setNameError(null);
                }}
                size="sm"
                tone="dark"
              />
              <NightButton
                busy={isSavingName}
                label="Save"
                onPress={() => void handleSaveName()}
                size="sm"
              />
            </View>
          ) : (
            <View className="flex-row items-center gap-2">
              <Text className={`flex-1 ${rowValue}`}>
                {me?.displayName ?? '—'}
              </Text>
              <NightButton
                accessibilityLabel="Edit display name"
                label="Edit"
                onPress={() => setIsEditingName(true)}
                size="sm"
                tone="cream"
              />
            </View>
          )}
          {nameError ? (
            <Text className="text-[15px] leading-[19px] font-bold text-error">
              {nameError}
            </Text>
          ) : null}
          <Text className={rowSmall}>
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
          className="min-h-[44px] flex-row items-center gap-2 active:opacity-70"
          onPress={() => setTzPickerOpen(true)}
        >
          <View className="flex-1 gap-1">
            <Text className={rowSmall}>Time zone</Text>
            <Text className={rowValue}>
              {(me?.timezone ?? deviceTz).replace(/_/g, ' ')}
            </Text>
            {!me?.timezone ? (
              <Text className={rowSmall}>Same as this device</Text>
            ) : null}
          </View>
          <Ionicons color={colors.textMuted} name="chevron-forward" size={18} />
        </Pressable>

        <View className="gap-1.5">
          <Text className={rowSmall}>Time format</Text>
          <SegmentedTabs
            options={
              [
                { value: 'en-US', label: '12-hour' },
                { value: 'en-GB', label: '24-hour' },
              ] as const
            }
            value={currentTimeFormat}
            onChange={handleTimeFormatSelect}
          />
        </View>
        <View className="gap-1.5">
          <Text className={rowSmall}>Units</Text>
          <SegmentedTabs
            options={UNIT_SYSTEMS.map((value) => ({
              value,
              label: unitSystemLabel(value),
            }))}
            value={currentUnits}
            onChange={(value) => handleUnitsSelect(value)}
          />
          {me?.units ? (
            <Pressable
              accessibilityRole="button"
              className="min-h-[44px] justify-center"
              onPress={() => handleUnitsSelect(null)}
            >
              <Text className="text-[15px] font-black text-accent">
                Match this device
              </Text>
            </Pressable>
          ) : (
            <Text className={rowSmall}>Same as this device</Text>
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
    </>
  );
  const app = (
    <>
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
              Alert.alert('Notifications aren’t on', 'Try again.');
            }
          }}
          status={pushPermission.status}
        />
      </SettingsSection>

      {NOTIFICATION_GROUPS.map((group) => (
        <SettingsSection key={group.title} title={group.title}>
          {group.note ? <Text className={rowSmall}>{group.note}</Text> : null}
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
                <Text className={rowLabel}>{row.label}</Text>
                <Text className={rowSmall}>{row.channel}</Text>
                {CHOICES[row.key].map(([value, label]) => (
                  <Pressable
                    accessibilityRole="radio"
                    accessibilityState={{
                      checked: selected === value,
                      disabled,
                    }}
                    className="min-h-[44px] flex-row items-center justify-between gap-3"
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
                          userFacingMessage(
                            err,
                            'That setting wasn’t saved. Try again.',
                          ),
                          'error',
                        ),
                      );
                    }}
                  >
                    <Text className="text-foreground flex-1 text-[16px] font-bold">
                      {label}
                    </Text>
                    <Ionicons
                      name={
                        selected === value
                          ? 'radio-button-on'
                          : 'radio-button-off'
                      }
                      size={26}
                      color={
                        selected === value ? colors.accent : colors.textMuted
                      }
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
          className="min-h-[44px] flex-row items-center gap-2.5 active:opacity-70"
          onPress={handleSignOut}
        >
          <Ionicons color={colors.text} name="log-out" size={22} />
          <Text className={rowLabel}>Sign out</Text>
        </Pressable>
        <View className="gap-1.5">
          <Pressable
            accessibilityRole="button"
            className="min-h-[44px] flex-row items-center gap-2.5 active:opacity-70"
            disabled={isDeletingAccount}
            onPress={handleDeleteAccount}
          >
            <Ionicons color={colors.error} name="trash" size={22} />
            <Text className="text-[17px] font-black text-error">
              {isDeletingAccount ? 'Deleting account…' : 'Delete account'}
            </Text>
          </Pressable>
          <Text className={rowSmall}>
            Permanently removes your account and all picks, scores, and
            followers. This cannot be undone.
          </Text>
        </View>
      </SettingsSection>
    </>
  );

  return (
    <ScrollView
      className="flex-1"
      contentContainerClassName="gap-7 px-4 pb-10 pt-3"
      contentContainerStyle={twoColumns ? PAIRED_COLUMNS : READABLE_COLUMN}
      // Save and Cancel sit beside the display name field. Without this the
      // first tap on either only put the keyboard away.
      keyboardShouldPersistTaps="handled"
    >
      {twoColumns ? (
        <View className="flex-row gap-7">
          <View className="flex-1 gap-7">{you}</View>
          <View className="flex-1 gap-7">{app}</View>
        </View>
      ) : (
        <>
          {you}
          {app}
        </>
      )}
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
    <Text className="text-muted text-center text-[14px]">
      Grand Prix Picks {parts.join(' ')}
    </Text>
  );
}

/** What a row is, what it is set to, and the small print under either. */
const rowLabel = 'text-foreground text-[17px] leading-[21px] font-bold';
const rowValue = 'text-foreground text-[18px] leading-[23px] font-black';
const rowSmall = 'text-muted text-[14px] leading-[18px] font-bold';

function SettingsSection({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  // `toArray` flattens a mapped list of rows. Without it the list counted as
  // one child and its rows sat against each other with no line between.
  return (
    <View className="gap-2">
      <NightTitle compact>{title}</NightTitle>
      <View className={nightPanel}>
        {Children.toArray(children).map((child, index) => (
          <View
            className={`px-3.5 py-3 ${index > 0 ? nightPanelRowDivider : ''}`}
            key={index}
          >
            {child}
          </View>
        ))}
      </View>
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
      className={`min-h-[44px] flex-row items-center justify-between gap-3 ${disabled ? 'opacity-50' : ''}`}
    >
      <View className="flex-1 gap-0.5">
        <Text className={rowLabel}>{label}</Text>
        <Text className={rowSmall}>{help}</Text>
      </View>
      <NightSwitch
        accessibilityHint={help}
        accessibilityLabel={label}
        disabled={disabled}
        onValueChange={onValueChange}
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
      <View className="min-h-[44px] flex-row items-center gap-3">
        <Text className={`flex-1 ${rowLabel}`}>On this device</Text>
        <Text className={rowValue}>
          {status === 'loading' ? 'Checking…' : 'On'}
        </Text>
      </View>
    );
  }

  const isDenied = status === 'denied';
  return (
    <View className="flex-row flex-wrap items-center gap-3">
      <View className="min-w-[160px] flex-1 gap-0.5">
        <Text className={rowLabel}>On this device</Text>
        {isDenied ? (
          <Text className={rowSmall}>
            {`Off in ${Platform.OS === 'ios' ? 'iOS' : 'Android'} settings`}
          </Text>
        ) : null}
      </View>
      <NightButton
        label={isDenied || !canAskAgain ? 'Open settings' : 'Allow'}
        onPress={isDenied || !canAskAgain ? onOpenSettings : onRequest}
        size="sm"
      />
    </View>
  );
}
