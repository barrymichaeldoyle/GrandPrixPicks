import { useMutation } from 'convex/react';
import * as Notifications from 'expo-notifications';
import { Alert } from 'react-native';

import { api } from '../integrations/convex/api';
import { captureAnalyticsEvent } from '../lib/analytics';
import {
  hasHandledPushPrePrompt,
  markPushPrePromptHandled,
  obtainExpoPushToken,
  pushPermissionStatus,
} from '../lib/pushRegistration';

/**
 * iOS shows the system notification prompt exactly once, so it must not be
 * spent at launch. This offers an in-app pre-prompt right after the user's
 * first successful pick save — the moment reminders become obviously useful.
 * Declining the pre-prompt leaves the system prompt unspent (Settings can
 * re-offer it); accepting triggers the real permission request.
 */
export function useOfferPushAfterFirstSave() {
  const saveToken = useMutation(api.push.saveExpoPushToken);

  return async function maybeOfferPush() {
    if (await hasHandledPushPrePrompt()) {
      return;
    }
    const perm = await Notifications.getPermissionsAsync();
    if (pushPermissionStatus(perm) !== 'undetermined') {
      // Already granted (registration is silent) or already denied.
      await markPushPrePromptHandled();
      return;
    }

    Alert.alert(
      'Turn on notifications?',
      'We’ll remind you if you haven’t picked, and tell you when your scores are in.',
      [
        {
          style: 'cancel',
          text: 'Not now',
          onPress: () => {
            captureAnalyticsEvent('push_pre_prompt_dismissed');
            void markPushPrePromptHandled();
          },
        },
        {
          text: 'Turn on',
          onPress: () => {
            void (async () => {
              await markPushPrePromptHandled();
              const token = await obtainExpoPushToken();
              captureAnalyticsEvent('push_permission_result', {
                granted: token !== null,
                source: 'first_save_pre_prompt',
              });
              if (token) {
                await saveToken({ token });
              }
            })().catch((err: unknown) => {
              console.warn('[notifications] registration failed', err);
              Alert.alert(
                'Notifications aren’t on',
                'You can turn them on in Settings.',
              );
            });
          },
        },
      ],
    );
  };
}
