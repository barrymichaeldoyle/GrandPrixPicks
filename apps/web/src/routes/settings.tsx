import { SEASON_PASS_SEASON } from '@grandprixpicks/shared/seasonPass';
import { api } from '@convex-generated/api';
import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { useMutation } from 'convex/react';
import { useQuery } from '@/integrations/convex/query';
import { useState } from 'react';

import { PageLoader } from '@/components/PageLoader';
import { usePushNotifications } from '@/hooks/usePushNotifications';
import { useViewerSession } from '@/integrations/clerk/useViewerSession';
import { trackRegionalPreference } from '@/lib/analytics';
import { toUserFacingMessage } from '@/lib/userFacingError';
import { useNow } from '@/lib/testing/now';
import { useSeasonPicksAnnounced } from '@/lib/seasonPicksFlag';

import { NotificationsSection } from './settings/-components/NotificationsSection';
import { DefaultPicksSettings } from './settings/-components/DefaultPicksSection';
import { ProfileSection } from './settings/-components/ProfileSection';
import { PurchaseSuccessBanner } from './settings/-components/PurchaseSuccessBanner';
import { RegionalSection } from './settings/-components/RegionalSection';
import { SeasonPassSection } from './settings/-components/SeasonPassSection';
import { SettingsPageSkeleton } from './settings/-components/SettingsPageSkeleton';
import { SignInRequired } from './settings/-components/SignInRequired';
import type { NotificationSettings } from './settings/-components/settingsTypes';
import { pageMeta } from '@/lib/site';
import {
  isObjectionableName,
  NAME_REJECTED_MESSAGE,
} from '@grandprixpicks/shared/nameFilter';

export const Route = createFileRoute('/settings')({
  validateSearch: (
    search: Record<string, unknown>,
  ): { purchase?: 'success'; season?: number } => {
    const purchase = search.purchase === 'success' ? 'success' : undefined;
    const rawSeason = search.season;
    const parsedSeason =
      typeof rawSeason === 'string' ? Number(rawSeason) : undefined;
    const season =
      parsedSeason && Number.isInteger(parsedSeason) ? parsedSeason : undefined;

    return { purchase, season };
  },
  component: SettingsPage,
  head: () =>
    pageMeta({
      title: 'Settings | Grand Prix Picks',
      description: 'Manage your Grand Prix Picks account settings.',
      path: '/settings',
      noIndex: true,
    }),
});

const USERNAME_COOLDOWN_MS = 90 * 24 * 60 * 60 * 1000;
const SETTINGS_NAV = [
  { href: '#profile', label: 'Profile' },
  { href: '#regional', label: 'Regional' },
  { href: '#notifications', label: 'Notifications' },
] as const;
/** Joins the nav after Profile once season picks are announced. */
const DEFAULT_PICKS_NAV = { href: '#default-picks', label: 'Default picks' };

const PUSH_SUBSCRIBE_ERROR =
  'Push notifications could not be turned on for this device. Try again.';
const SETTING_SAVE_ERROR = 'That setting was not saved. Try again.';

function SettingsPage() {
  const { isSignedIn, isLoaded } = useViewerSession();
  const navigate = useNavigate();
  const search = Route.useSearch();
  const seasonPicksAnnounced = useSeasonPicksAnnounced();
  const settingsNav = seasonPicksAnnounced
    ? [SETTINGS_NAV[0], DEFAULT_PICKS_NAV, ...SETTINGS_NAV.slice(1)]
    : SETTINGS_NAV;

  const me = useQuery(api.users.me, isSignedIn ? {} : 'skip');
  const hasCurrentSeasonPass = useQuery(
    api.users.hasSeasonPassForSeason,
    isSignedIn ? { season: SEASON_PASS_SEASON } : 'skip',
  );

  const purchaseSeason = search.season ?? SEASON_PASS_SEASON;
  const showPurchaseSuccess = search.purchase === 'success';
  const hasSeasonPassForPurchase = useQuery(
    api.users.hasSeasonPassForSeason,
    isSignedIn && showPurchaseSuccess && purchaseSeason !== SEASON_PASS_SEASON
      ? { season: purchaseSeason }
      : 'skip',
  );
  const hasPassForSuccessBanner =
    purchaseSeason === SEASON_PASS_SEASON
      ? hasCurrentSeasonPass
      : hasSeasonPassForPurchase;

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
  }) {
    if (settings.timezone !== undefined) {
      setOptimisticTimezone(settings.timezone);
    }
    if (settings.locale !== undefined) {
      setOptimisticLocale(settings.locale);
    }

    trackRegionalPreference(settings);

    updateRegional(settings).catch(() => {
      if (settings.timezone !== undefined) {
        setOptimisticTimezone(undefined);
      }
      if (settings.locale !== undefined) {
        setOptimisticLocale(undefined);
      }
    });
  }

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
    <div className="bg-page">
      <div className="mx-auto max-w-6xl px-4 py-6 sm:py-8">
        <header className="mb-6 max-w-2xl">
          <h1 className="font-title text-3xl leading-tight font-semibold text-text sm:text-4xl">
            Settings
          </h1>
          <p className="gpp-reading-copy mt-2 text-text-muted">
            Manage your identity, regional preferences, and alerts.
          </p>
        </header>

        {showPurchaseSuccess ? (
          <PurchaseSuccessBanner
            season={purchaseSeason}
            hasSeasonPass={hasPassForSuccessBanner}
            onDismiss={() => {
              void navigate({ to: '/settings', replace: true });
            }}
          />
        ) : null}

        <div className="grid items-start gap-6 md:grid-cols-[10rem_minmax(0,1fr)] lg:gap-10">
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
            className="sticky top-(--nav-height) z-10 -mx-1 flex gap-1 overflow-x-auto bg-page px-1 py-1 md:top-[calc(var(--nav-height)+2rem)] md:mx-0 md:flex-col md:overflow-visible md:bg-transparent md:p-0"
          >
            {settingsNav.map((item) => (
              <a
                key={item.href}
                href={item.href}
                className="shrink-0 rounded-sm px-3 py-2 text-sm font-medium text-text-muted transition-colors hover:bg-surface-muted hover:text-text focus-visible:ring-2 focus-visible:ring-accent/55 focus-visible:outline-none md:px-2"
              >
                {item.label}
              </a>
            ))}
          </nav>

          <div className="min-w-0 space-y-4">
            <ProfileSection user={me} {...profileForm} />

            {seasonPicksAnnounced ? <DefaultPicksSettings /> : null}

            {hasCurrentSeasonPass === true ? (
              <SeasonPassSection
                season={SEASON_PASS_SEASON}
                hasSeasonPass={hasCurrentSeasonPass}
              />
            ) : null}

            <RegionalSection
              timezone={displayTimezone}
              locale={displayLocale}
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
          </div>
        </div>
      </div>
    </div>
  );
}

function resolveNotificationSettings(
  user:
    | (Partial<NotificationSettings> & {
        timezone?: string | null;
        locale?: string | null;
      })
    | null
    | undefined,
  optimistic: Partial<NotificationSettings> | null,
): NotificationSettings {
  return {
    emailPredictionReminders:
      optimistic?.emailPredictionReminders ??
      user?.emailPredictionReminders ??
      true,
    emailResults: optimistic?.emailResults ?? user?.emailResults ?? true,
    pushPredictionReminders:
      optimistic?.pushPredictionReminders ??
      user?.pushPredictionReminders ??
      true,
    pushPredictionLockReminders:
      optimistic?.pushPredictionLockReminders ??
      user?.pushPredictionLockReminders ??
      true,
    pushResults: optimistic?.pushResults ?? user?.pushResults ?? true,
    pushSessionLocked:
      optimistic?.pushSessionLocked ?? user?.pushSessionLocked ?? false,
    preferPushReminders:
      optimistic?.preferPushReminders ?? user?.preferPushReminders ?? true,
    pushNews: optimistic?.pushNews ?? user?.pushNews ?? false,
    newsPushPreference:
      optimistic?.newsPushPreference ??
      user?.newsPushPreference ??
      (user?.pushNews ? 'pick_related' : 'off'),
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
