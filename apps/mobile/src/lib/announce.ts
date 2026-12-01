import { useEffect, useRef } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';

/** Read `message` out to VoiceOver or TalkBack. Silent when neither is on. */
export function announce(message: string) {
  AccessibilityInfo.announceForAccessibility(message);
}

/**
 * Announce `message` on iOS whenever it changes after mount.
 *
 * `accessibilityLiveRegion` does this on Android and is ignored by iOS, so a
 * status line that relied on it was silent to VoiceOver. Pass `null` while
 * there is nothing to say.
 */
export function useAnnounceOnIOS(message: string | null) {
  const previous = useRef(message);
  useEffect(() => {
    if (previous.current === message) {
      return;
    }
    previous.current = message;
    if (Platform.OS === 'ios' && message) {
      announce(message);
    }
  }, [message]);
}
