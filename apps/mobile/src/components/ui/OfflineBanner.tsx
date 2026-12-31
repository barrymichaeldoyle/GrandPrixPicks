import { Ionicons } from './Ionicons';
import { useConvexConnectionState } from 'convex/react';
import { useEffect, useState } from 'react';

import { useAnnounceOnIOS } from '../../lib/announce';
import { colors } from '../../theme/tokens';
import { Text, View } from '../../tw';

/**
 * Long enough that a tunnel or a lift does not flash a banner at someone who
 * never noticed. Matches the web's delay.
 */
const OFFLINE_MESSAGE =
  'No connection. Picks will not save until you are back online.';
const OFFLINE_DELAY_MS = 3000;

/**
 * A cold start with no connection never connects, so `hasEverConnected`
 * alone kept the banner off for exactly the launch that needed it. After this
 * long without a first connection, say so.
 */
const FIRST_CONNECT_GRACE_MS = 8000;

/**
 * Once one banner has waited out its delay, the app is known to be offline:
 * each tab mounts its own banner, and making every one of them wait again
 * read as the connection coming and going between tabs.
 */
let knownOffline = false;

/**
 * Says so when the app cannot reach Convex.
 *
 * Mobile needs this more than the web does, and had none: connectivity drops
 * constantly on a phone, and this app's whole premise is a deadline. Silently
 * failing to submit picks because the train went into a tunnel is the worst
 * failure this product has, and it was invisible.
 *
 * The signal is the Convex socket rather than a network library, because
 * reaching the backend is the thing that actually matters and it needs no new
 * dependency. A cold start gets a longer grace period, since the first
 * connection taking a few seconds is not an outage.
 */
export function OfflineBanner() {
  const { isWebSocketConnected, hasEverConnected } = useConvexConnectionState();
  const isOffline = !isWebSocketConnected;
  const [visible, setVisible] = useState(() => isOffline && knownOffline);
  const delayMs = hasEverConnected ? OFFLINE_DELAY_MS : FIRST_CONNECT_GRACE_MS;

  useEffect(() => {
    if (!isOffline) {
      knownOffline = false;
      // Convex connection state is external; reconnecting cancels the delay.
      // oxlint-disable-next-line react/set-state-in-effect
      setVisible(false);
      return;
    }
    const timer = setTimeout(() => {
      knownOffline = true;
      setVisible(true);
    }, delayMs);
    return () => clearTimeout(timer);
  }, [delayMs, isOffline]);

  useAnnounceOnIOS(visible ? OFFLINE_MESSAGE : null);

  if (!visible) {
    return null;
  }

  return (
    <View
      accessibilityLiveRegion="polite"
      accessibilityRole="alert"
      className="flex-row items-center justify-center gap-2 border-b-4 border-ink bg-panel px-4 py-2"
    >
      <Ionicons color={colors.text} name="cloud-offline" size={14} />
      <Text className="text-foreground shrink text-[14px] font-bold">
        {OFFLINE_MESSAGE}
      </Text>
    </View>
  );
}
