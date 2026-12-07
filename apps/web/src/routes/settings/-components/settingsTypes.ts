type EmailReminderMode = 'when_no_push' | 'always' | 'off';

export type NotificationSettings = {
  emailReminderMode: EmailReminderMode;
  emailResults: boolean;
  emailSeasonUpdates: boolean;
  pushPredictionReminders: boolean;
  pushPredictionLockReminders: boolean;
  pushResults: boolean;
  pushSessionLocked: boolean;
  pushSeasonUpdates: boolean;
  newsPushPreference: 'off' | 'pick_related' | 'all';
  notificationQuietHours: boolean;
};

export type SettingsUser = {
  avatarUrl?: string | null;
  displayName?: string | null;
  username?: string | null;
  usernameChangedAt?: number | null;
};
