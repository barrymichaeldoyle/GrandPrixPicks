import {
  USERNAME_COOLDOWN_MS,
  USERNAME_PATTERN,
} from '@grandprixpicks/shared/displayName';
import {
  isObjectionableName,
  NAME_REJECTED_MESSAGE,
} from '@grandprixpicks/shared/nameFilter';
import { useMutation } from 'convex/react';
import * as Haptics from 'expo-haptics';
import { useState } from 'react';
import { Alert } from 'react-native';

import { api } from '../../integrations/convex/api';
import { useUserDateFormat } from '../../lib/dates';
import { userFacingMessage } from '../../lib/userFacingError';
import { useToast } from '../../providers/ToastProvider';
import { colors } from '../../theme/tokens';
import { ActivityIndicator, Pressable, Text, TextInput, View } from '../../tw';

/**
 * The username row in Settings, as web's `ProfileSection`: editable, with
 * the same 90-day lock and the same warning before a change, because a
 * username is the profile link and the name on every public board.
 *
 * A player with no username yet (web sign-up stopped asking on 2026-11-19)
 * sets a first one here; that starts no lock, so it skips the warning.
 */
export function UsernameField({
  username,
  usernameChangedAt,
}: {
  username: string | undefined;
  usernameChangedAt: number | undefined;
}) {
  const { showToast } = useToast();
  const { formatLongDate } = useUserDateFormat();
  const updateProfile = useMutation(api.users.updateProfile);
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const lockedUntil = usernameChangedAt
    ? usernameChangedAt + USERNAME_COOLDOWN_MS
    : null;
  const isLocked = lockedUntil !== null && Date.now() < lockedUntil;

  function startEditing() {
    setDraft(username ?? '');
    setError(null);
    setIsEditing(true);
  }

  async function save(next: string) {
    setIsSaving(true);
    setError(null);
    try {
      await updateProfile({ username: next });
      setIsEditing(false);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      showToast('Username saved', 'success');
    } catch (err) {
      setError(userFacingMessage(err, 'Your username wasn’t updated.'));
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    } finally {
      setIsSaving(false);
    }
  }

  function handleSave() {
    const next = draft.trim().toLowerCase();
    if (next === (username ?? '')) {
      setIsEditing(false);
      return;
    }
    if (!USERNAME_PATTERN.test(next)) {
      setError(
        'Use 3 to 30 lowercase letters, numbers, underscores or hyphens.',
      );
      return;
    }
    if (isObjectionableName(next)) {
      setError(NAME_REJECTED_MESSAGE);
      return;
    }
    if (!username) {
      void save(next);
      return;
    }
    Alert.alert(
      `Change to @${next}?`,
      "Changing your username will break any existing links to your profile. You won't be able to change it again for 90 days.",
      [
        { style: 'cancel', text: 'Cancel' },
        { onPress: () => void save(next), text: 'Change' },
      ],
    );
  }

  return (
    <View className="gap-1.5">
      <Text className="text-muted text-xs font-medium">Username</Text>
      {isEditing ? (
        <View className="flex-row items-center gap-2">
          <View className="flex-1 flex-row items-center rounded-md border border-border bg-surface-elevated px-3">
            <Text className="text-muted text-[15px]">@</Text>
            <TextInput
              autoCapitalize="none"
              autoComplete="username"
              autoCorrect={false}
              autoFocus
              editable={!isSaving}
              maxLength={30}
              onChangeText={(value) => {
                setDraft(value);
                setError(null);
              }}
              onSubmitEditing={handleSave}
              placeholder="username"
              placeholderTextColor={colors.textMuted}
              className="text-foreground flex-1 py-2 pl-0.5 text-[15px]"
              returnKeyType="done"
              value={draft}
            />
          </View>
          <Pressable
            accessibilityRole="button"
            disabled={isSaving}
            onPress={() => {
              setIsEditing(false);
              setError(null);
            }}
            className="items-center rounded-md border border-border px-3 py-2"
          >
            <Text className="text-foreground text-[13px] font-bold">
              Cancel
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            disabled={isSaving}
            onPress={handleSave}
            className="items-center rounded-md bg-button-accent px-3 py-2"
          >
            {isSaving ? (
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
            {username ? `@${username}` : 'Not set'}
          </Text>
          {isLocked ? null : (
            <Pressable
              accessibilityLabel={username ? 'Edit username' : 'Set username'}
              accessibilityRole="button"
              onPress={startEditing}
              className="items-center rounded-md border border-border px-3 py-2"
            >
              <Text className="text-foreground text-[13px] font-bold">
                {username ? 'Edit' : 'Set'}
              </Text>
            </Pressable>
          )}
        </View>
      )}
      {error ? <Text className="text-xs text-error">{error}</Text> : null}
      {isLocked && lockedUntil ? (
        <Text className="text-muted text-xs">
          You can change your username again on{' '}
          {formatLongDate(new Date(lockedUntil).toISOString())}.
        </Text>
      ) : !username && !isEditing ? (
        <Text className="text-muted text-xs">
          Without one you show as Anonymous on the leaderboards.
        </Text>
      ) : null}
    </View>
  );
}
