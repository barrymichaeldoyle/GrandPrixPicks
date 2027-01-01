import { api } from '@convex-generated/api';
import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { useMutation } from 'convex/react';
import { useQuery } from '@/integrations/convex/query';
import { useEffect, useState } from 'react';
import type { UnitSystem } from '@grandprixpicks/shared/units';

import { SettingsSection } from '@/components/SettingsSection';
import { CarEditor } from '@/components/YourCar/CarEditor';
import { PageLoader } from '@/components/PageLoader';
import { usePushNotifications } from '@/hooks/usePushNotifications';
import { useViewerSession } from '@/integrations/clerk/useViewerSession';
import { trackRegionalPreference } from '@/lib/analytics';
import { toUserFacingMessage } from '@/lib/userFacingError';
import { useNow } from '@/lib/testing/now';
import { useSeasonPicksAnnounced } from '@/lib/seasonPicksFlag';

import { NotificationsSection } from './settings/-components/NotificationsSection';
import { FamilySection } from './settings/-components/FamilySection';
import { DefaultPicksSettings } from './settings/-components/DefaultPicksSection';
import { ProfileSection } from './settings/-components/ProfileSection';
import { RegionalSection } from './settings/-components/RegionalSection';
import { SettingsPageSkeleton } from './settings/-components/SettingsPageSkeleton';
import { SignInRequired } from './settings/-components/SignInRequired';
import type { NotificationSettings } from './settings/-components/settingsTypes';
import { pageMeta } from '@/lib/site';
import {
  isObjectionableName,
  NAME_REJECTED_MESSAGE,
} from '@grandprixpicks/shared/nameFilter';
import { USERNAME_COOLDOWN_MS } from '@grandprixpicks/shared/displayName';

export const Route = createFileRoute('/settings')({
  component: SettingsPage,
  head: () =>
    pageMeta({
      title: 'Settings | Grand Prix Picks',
      description: 'Manage your Grand Prix Picks account settings.',
      path: '/settings',
      noIndex: true,
    }),
});

const SETTINGS_NAV = [
  { href: '#profile', label: 'Profile' },
  { href: '#your-car', label: 'Your car' },
  { href: '#regional', label: 'Regional' },
  { href: '#notifications', label: 'Notifications' },
  { href: '#family', label: 'Family' },
] as const;
/** Joins the nav after your car once season picks are announced. */
const DEFAULT_PICKS_NAV = { href: '#default-picks', label: 'Default picks' };

const PUSH_SUBSCRIBE_ERROR =
  'Push notifications could not be turned on for this device. Try again.';
const SETTING_SAVE_ERROR = 'That setting was not saved. Try again.';

function SettingsPage() {
  const { isSignedIn, isLoaded } = useViewerSession();
  const navigate = useNavigate();
  const seasonPicksAnnounced = useSeasonPicksAnnounced();
  const settingsNav = seasonPicksAnnounced
    ? [...SETTINGS_NAV.slice(0, 2), DEFAULT_PICKS_NAV, ...SETTINGS_NAV.slice(2)]
    : SETTINGS_NAV;

  const me = useQuery(api.users.me, isSignedIn ? {} : 'skip');

  const updateNotifications = useMutation(api.users.updateNotificationSettings);
  const updateProfile = useMutation(api.users.updateProfile);
  const updateRegional = useMutation(api.users.updateRegionalSettings);

  const pushNotifications = usePushNotifications();
  const [notificationError, setNotificationError] = useState<string | null>(
    null,
  );
  const [optimisticNotificationSettings, setOptimisticNotificationSettings] =
    useState<Partial<NotificationSettings> | null>(null);
  const [optimisticTimezone, setOptimisticTimezone] = useState<
    string | null | undefined
  >(undefined);
  const [optimisticLocale, setOptimisticLocale] = useState<
    string | null | undefined
  >(undefined);
  const [optimisticUnits, setOptimisticUnits] = useState<
    UnitSystem | null | undefined
  >(undefined);

  const profileForm = useProfileForm({
    user: me,
    updateProfile,
    onUsernameChanged: (username) => {
      void navigate({
        to: '/p/$username',
        params: { username },
        search: { from: undefined, fromLabel: undefined },
      });
    },
  });

  const notificationSettings = resolveNotificationSettings(
    me,
    optimisticNotificationSettings,
  );
  const timezoneUpdateSettled =
    optimisticTimezone !== undefined &&
    (me?.timezone === optimisticTimezone ||
      (me?.timezone === undefined && optimisticTimezone === null));
  const localeUpdateSettled =
    optimisticLocale !== undefined &&
    (me?.locale === optimisticLocale ||
      (me?.locale === undefined && optimisticLocale === null));
  const displayTimezone =
    optimisticTimezone !== undefined && !timezoneUpdateSettled
      ? (optimisticTimezone ?? undefined)
      : me?.timezone;
  const displayLocale =
    optimisticLocale !== undefined && !localeUpdateSettled
      ? (optimisticLocale ?? undefined)
      : me?.locale;
  const unitsUpdateSettled =
    optimisticUnits !== undefined &&
    (me?.units === optimisticUnits ||
      (me?.units === undefined && optimisticUnits === null));
  const displayUnits =
    optimisticUnits !== undefined && !unitsUpdateSettled
      ? (optimisticUnits ?? undefined)
      : me?.units;

  function updateNotificationSetting(patch: Partial<NotificationSettings>) {
    setOptimisticNotificationSettings((prev) => ({ ...prev, ...patch }));
    setNotificationError(null);
    void (async () => {
      const enablingPush =
        patch.pushPredictionReminders === true || patch.pushResults === true;
      if (enablingPush && !pushNotifications.isSubscribed) {
        let subscribed = false;
        try {
          subscribed = await pushNotifications.subscribe();
        } catch {
          setNotificationError(PUSH_SUBSCRIBE_ERROR);
        }
        if (!subscribed) {
          // Refused, unsupported or failed: nothing would arrive on this
          // device, so the setting stays off rather than saying it is on.
          setOptimisticNotificationSettings(null);
          return;
        }
      }
      try {
        await updateNotifications(patch);
      } catch {
        // The toggle used to snap back with no word of why.
        setOptimisticNotificationSettings(null);
        setNotificationError(SETTING_SAVE_ERROR);
      }
    })();
  }

  function updateRegionalSettings(settings: {
    timezone?: string | null;
    locale?: string | null;
    units?: UnitSystem | null;
  }) {
    if (settings.timezone !== undefined) {
      setOptimisticTimezone(settings.timezone);
    }
    if (settings.locale !== undefined) {
      setOptimisticLocale(settings.locale);
    }
    if (settings.units !== undefined) {
      setOptimisticUnits(settings.units);
    }

    if (settings.timezone !== undefined || settings.locale !== undefined) {
      trackRegionalPreference(settings);
    }

    updateRegional(settings).catch(() => {
      if (settings.timezone !== undefined) {
        setOptimisticTimezone(undefined);
      }
      if (settings.locale !== undefined) {
        setOptimisticLocale(undefined);
      }
      if (settings.units !== undefined) {
        setOptimisticUnits(undefined);
      }
    });
  }

  // The sections arrive after the page does, so a link to one of them has
  // nothing to scroll to until they are here.
  const ready = isSignedIn && isLoaded && Boolean(me);
  useEffect(() => {
    if (ready && window.location.hash) {
      document
        .getElementById(window.location.hash.slice(1))
        ?.scrollIntoView({ block: 'start' });
    }
  }, [ready]);

  // Signed-out is resolved at SSR, so it renders before Clerk boots rather
  // than behind the loader.
  if (!isSignedIn) {
    return <SignInRequired />;
  }

  if (!isLoaded) {
    return <PageLoader />;
  }

  if (me === undefined) {
    return <SettingsPageSkeleton />;
  }

  return (
    <div>
      <div className="mx-auto max-w-6xl px-4 py-6 sm:py-8">
        <h1 className="night-title mb-6">Settings</h1>

        <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 md:grid-cols-[10rem_minmax(0,1fr)] lg:gap-10">
          <nav
            aria-label="Settings sections"
            // Flush under the header, not 16px below it. `top-20` was a
            // hand-measured 80px against a header that is 64px, so the strip
            // stuck with a gap and page content scrolled through it. Reading
            // the same token the header sizes itself with (`h-(--nav-height)`
            // in Header.tsx) keeps the two together if that value ever moves.
            //
            // Opaque, too: at `bg-page/95` the section heading underneath
            // showed through the tabs as a ghost. There is nothing to gain
            // from 5% here — it is a bar that exists to cover what passes
            // behind it. From `md` the strip becomes a sidebar in its own grid
            // column, so it goes transparent and takes a deliberate offset
            // below the header instead — the same `calc()` shape the rails in
            // AppPageLayout use, so it keeps its current 2rem of breathing
            // room without hardcoding what the header happens to measure.
            className="sticky top-(--nav-height) z-10 -mx-4 flex gap-1 overflow-x-auto bg-page px-4 py-1.5 md:top-[calc(var(--nav-height)+2rem)] md:mx-0 md:flex-col md:overflow-visible md:bg-transparent md:p-0"
          >
            {settingsNav.map((item) => (
              <a
                key={item.href}
                href={item.href}
                className="shrink-0 rounded-md px-3 py-2.5 text-sm font-bold text-text-muted transition-colors hover:bg-row-hover hover:text-text md:py-2"
              >
                {item.label}
              </a>
            ))}
          </nav>

          <div className="min-w-0 space-y-4">
            <ProfileSection user={me} {...profileForm} />

            {me ? (
              <SettingsSection id="your-car" title="Your car">
                <CarEditor player={{ ...me, userId: me._id }} />
              </SettingsSection>
            ) : null}

            {seasonPicksAnnounced ? <DefaultPicksSettings /> : null}

            <RegionalSection
              timezone={displayTimezone}
              locale={displayLocale}
              units={displayUnits}
              loading={false}
              onUpdate={updateRegionalSettings}
            />

            <NotificationsSection
              settings={notificationSettings}
              isPushSupported={pushNotifications.isSupported}
              pushPermission={pushNotifications.permission}
              isPushSubscribed={pushNotifications.isSubscribed}
              isPushLoading={pushNotifications.isLoading}
              errorMessage={notificationError}
              onSubscribePush={() => {
                setNotificationError(null);
                pushNotifications.subscribe().catch(() => {
                  setNotificationError(PUSH_SUBSCRIBE_ERROR);
                });
              }}
              onUnsubscribePush={() => void pushNotifications.unsubscribe()}
              onUpdateSetting={updateNotificationSetting}
            />

            <FamilySection />
          </div>
        </div>
      </div>
    </div>
  );
}

function resolveNotificationSettings(
  user: Partial<NotificationSettings> | null | undefined,
  optimistic: Partial<NotificationSettings> | null,
): NotificationSettings {
  const pushResults = optimistic?.pushResults ?? user?.pushResults ?? true;
  return {
    emailReminderMode:
      optimistic?.emailReminderMode ??
      user?.emailReminderMode ??
      'when_no_push',
    emailResults: optimistic?.emailResults ?? user?.emailResults ?? true,
    emailSeasonUpdates:
      optimistic?.emailSeasonUpdates ?? user?.emailSeasonUpdates ?? true,
    pushPredictionReminders:
      optimistic?.pushPredictionReminders ??
      user?.pushPredictionReminders ??
      true,
    pushPredictionLockReminders:
      optimistic?.pushPredictionLockReminders ??
      user?.pushPredictionLockReminders ??
      true,
    pushResults,
    pushSessionLocked:
      optimistic?.pushSessionLocked ?? user?.pushSessionLocked ?? false,
    pushSeasonUpdates:
      optimistic?.pushSeasonUpdates ?? user?.pushSeasonUpdates ?? pushResults,
    newsPushPreference:
      optimistic?.newsPushPreference ?? user?.newsPushPreference ?? 'off',
    notificationQuietHours:
      optimistic?.notificationQuietHours ??
      user?.notificationQuietHours ??
      true,
  };
}

function useProfileForm({
  user,
  updateProfile,
  onUsernameChanged,
}: {
  user:
    | {
        displayName?: string | null;
        username?: string | null;
        usernameChangedAt?: number | null;
      }
    | null
    | undefined;
  updateProfile: (args: {
    displayName: string;
    username?: string;
  }) => Promise<unknown>;
  onUsernameChanged: (username: string) => void;
}) {
  const now = useNow(60_000);
  const [isEditing, setIsEditing] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [username, setUsername] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showUsernameConfirm, setShowUsernameConfirm] = useState(false);

  const usernameCooldownUntil = user?.usernameChangedAt
    ? user.usernameChangedAt + USERNAME_COOLDOWN_MS
    : null;
  const isUsernameLocked =
    usernameCooldownUntil !== null && now < usernameCooldownUntil;

  function onStartEditing() {
    setDisplayName(user?.displayName ?? '');
    setUsername(user?.username ?? '');
    setError(null);
    setShowUsernameConfirm(false);
    setIsEditing(true);
  }

  function onCancelEditing() {
    setIsEditing(false);
    setError(null);
    setShowUsernameConfirm(false);
  }

  function onUsernameChange(value: string) {
    setUsername(value);
    setShowUsernameConfirm(false);
  }

  async function onSave() {
    const trimmedUsername = username.trim().toLowerCase();
    const usernameChanged = trimmedUsername !== (user?.username ?? '');

    if (
      isObjectionableName(displayName) ||
      (usernameChanged && isObjectionableName(trimmedUsername))
    ) {
      setError(NAME_REJECTED_MESSAGE);
      return;
    }

    if (usernameChanged && !showUsernameConfirm) {
      setShowUsernameConfirm(true);
      return;
    }

    setIsSubmitting(true);
    setError(null);

    try {
      await updateProfile({
        displayName,
        ...(usernameChanged ? { username: trimmedUsername } : {}),
      });
      setIsEditing(false);
      setShowUsernameConfirm(false);

      if (usernameChanged) {
        onUsernameChanged(trimmedUsername);
      }
    } catch (caught) {
      setError(
        caught instanceof Error
          ? toUserFacingMessage(
              caught,
              'Your profile wasn’t updated. Try again.',
            )
          : 'Your profile wasn’t updated. Try again.',
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return {
    isEditing,
    displayName,
    username,
    usernameCooldownUntil,
    isUsernameLocked,
    showUsernameConfirm,
    isSubmitting,
    error,
    onStartEditing,
    onCancelEditing,
    onDisplayNameChange: setDisplayName,
    onUsernameChange,
    onSave,
  };
}
