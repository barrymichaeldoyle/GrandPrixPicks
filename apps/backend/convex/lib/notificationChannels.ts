import type { Doc } from '../_generated/dataModel';

type User = Doc<'users'>;
type Channel = 'none' | 'email' | 'push' | 'both';
function legacy(value: Channel | undefined, channel: 'email' | 'push') {
  return value === undefined
    ? undefined
    : value === channel || value === 'both';
}
export function wantsEmailPredictionReminders(user: User): boolean {
  return (
    !user.emailSuppressed &&
    (user.emailPredictionReminders ??
      legacy(user.predictionReminderChannel, 'email') ??
      user.emailReminders ??
      true)
  );
}
export function wantsEmailResults(user: User): boolean {
  return (
    !user.emailSuppressed &&
    (user.emailResults ??
      legacy(user.resultsNotificationChannel, 'email') ??
      user.emailReminders ??
      true)
  );
}
export function wantsPushPredictionReminders(user: User): boolean {
  return (
    user.pushPredictionReminders ??
    legacy(user.predictionReminderChannel, 'push') ??
    user.pushReminders ??
    true
  );
}
export function wantsPushPredictionLockReminders(user: User): boolean {
  return (
    user.pushPredictionLockReminders ??
    legacy(user.predictionReminderChannel, 'push') ??
    user.pushReminders ??
    true
  );
}
export function wantsPushResults(user: User): boolean {
  return (
    user.pushResults ??
    legacy(user.resultsNotificationChannel, 'push') ??
    user.pushReminders ??
    true
  );
}
/**
 * Off-season and new-season announcements: season picks opening, a new
 * calendar, round 1 opening. Email defaults on. The backfill in
 * `notificationPreferenceMigrations` turned it off for every player who had
 * already switched off all email before it existed.
 */
export function wantsEmailSeasonUpdates(user: User): boolean {
  return !user.emailSuppressed && (user.emailSeasonUpdates ?? true);
}
/** Push follows the player's results push until they choose. */
export function wantsPushSeasonUpdates(user: User): boolean {
  return user.pushSeasonUpdates ?? wantsPushResults(user);
}
export function wantsPushSessionLocked(user: User): boolean {
  return user.pushSessionLocked ?? false;
}
export function wantsPushNews(user: User): boolean {
  return newsPushPreference(user) !== 'off';
}
export function newsPushPreference(user: User): 'off' | 'pick_related' | 'all' {
  return (
    user.newsPushPreference ?? (user.pushNews === true ? 'pick_related' : 'off')
  );
}
export function wantsNewsCategory(
  user: User,
  category: 'pick_related' | 'general',
): boolean {
  const preference = newsPushPreference(user);
  return (
    preference === 'all' ||
    (preference === 'pick_related' && category === 'pick_related')
  );
}
/** An explicit email choice always wins; implicit reminders prefer available push. */
export function shouldEmailReminder(user: User, healthyPush: boolean): boolean {
  if (!wantsEmailPredictionReminders(user)) {
    return false;
  }
  return !resolvedPreferPushReminders(user) || !healthyPush;
}
export type EmailReminderMode = 'when_no_push' | 'always' | 'off';
/**
 * The two stored reminder-email fields read as the one choice the settings
 * screens offer.
 */
export function emailReminderMode(user: User): EmailReminderMode {
  if (!wantsEmailPredictionReminders(user)) {
    return 'off';
  }
  return resolvedPreferPushReminders(user) ? 'when_no_push' : 'always';
}
export function emailReminderModePatch(mode: EmailReminderMode) {
  return mode === 'off'
    ? { emailPredictionReminders: false }
    : {
        emailPredictionReminders: true,
        preferPushReminders: mode === 'when_no_push',
      };
}
function resolvedPreferPushReminders(user: User): boolean {
  return (
    user.preferPushReminders ??
    (user.emailPredictionReminders ??
      legacy(user.predictionReminderChannel, 'email') ??
      user.emailReminders) !== true
  );
}
export function resolvedNotificationSettings(user: User) {
  return {
    emailReminderMode: emailReminderMode(user),
    emailSeasonUpdates: wantsEmailSeasonUpdates(user),
    pushSeasonUpdates: wantsPushSeasonUpdates(user),
    emailPredictionReminders: wantsEmailPredictionReminders(user),
    emailResults: wantsEmailResults(user),
    pushPredictionReminders: wantsPushPredictionReminders(user),
    pushPredictionLockReminders: wantsPushPredictionLockReminders(user),
    pushResults: wantsPushResults(user),
    pushSessionLocked: wantsPushSessionLocked(user),
    pushNews: wantsPushNews(user),
    newsPushPreference: newsPushPreference(user),
    notificationQuietHours: user.notificationQuietHours ?? true,
    preferPushReminders: resolvedPreferPushReminders(user),
  };
}

/**
 * What an email's unsubscribe link can switch off: the topic the email belongs
 * to, or every email at once.
 */
export const EMAIL_UNSUBSCRIBE_CATEGORIES = [
  'reminders',
  'results',
  'season_updates',
  'all',
] as const;
export type EmailUnsubscribeCategory =
  (typeof EMAIL_UNSUBSCRIBE_CATEGORIES)[number];
export function isEmailUnsubscribeCategory(
  value: string | null,
): value is EmailUnsubscribeCategory {
  return (
    EMAIL_UNSUBSCRIBE_CATEGORIES as ReadonlyArray<string | null>
  ).includes(value);
}
export function emailUnsubscribePatch(category: EmailUnsubscribeCategory) {
  switch (category) {
    case 'reminders':
      return { emailPredictionReminders: false };
    case 'results':
      return { emailResults: false };
    case 'season_updates':
      return { emailSeasonUpdates: false };
    case 'all':
      return {
        emailPredictionReminders: false,
        emailResults: false,
        emailSeasonUpdates: false,
      };
  }
}
