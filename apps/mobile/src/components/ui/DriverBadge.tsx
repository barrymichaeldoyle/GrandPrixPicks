import type { StyleProp, ViewStyle } from 'react-native';

import { useDriverCard } from '../../providers/DriverCardProvider';
import { Pressable } from '../../tw';
import { CodePlate } from '../night/CodePlate';
import { hasDriverDetail } from './DriverCard';

/**
 * A driver's code plate that opens their card when tapped, matching web's
 * `DriverBadge`. A plate that never opens anything is a plain `CodePlate`.
 */
export function DriverBadge({
  code,
  team,
  number,
  displayName,
  nationality,
  showNumber = false,
  size = 'sm',
  interactive = true,
  picked = false,
  style,
}: {
  code: string;
  team?: string | null;
  number?: number | null;
  /** Identity, for the card a tap opens. Without any of it the chip is inert. */
  displayName?: string | null;
  nationality?: string | null;
  showNumber?: boolean;
  size?: 'sm' | 'md';
  /** No longer changes anything: every plate is the team's colour. */
  fill?: 'elevated' | 'sunken';
  /**
   * `false` inside another modal. The driver card is a modal at the app root,
   * and on iOS a tap from inside the results sheet did not bring it up.
   */
  interactive?: boolean;
  /** A driver the player has picked: a yellow outline. */
  picked?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const { showDriver } = useDriverCard();
  const driver = { code, team, number, displayName, nationality };

  // Web opens the same card on hover. A chip that knows nothing but its code
  // stays a plain chip rather than lifting a finger and showing nothing.
  if (!interactive || !hasDriverDetail(driver)) {
    return (
      <CodePlate
        code={code}
        highlighted={picked}
        number={showNumber ? number : null}
        size={size}
        style={style}
        team={team}
      />
    );
  }

  return (
    <Pressable
      accessibilityHint="Shows the driver's number, name and team"
      accessibilityLabel={displayName ?? code}
      accessibilityRole="button"
      hitSlop={size === 'sm' ? { bottom: 9, top: 9 } : { bottom: 5, top: 5 }}
      onPress={() => showDriver(driver)}
      style={style}
    >
      <CodePlate
        code={code}
        highlighted={picked}
        number={showNumber ? number : null}
        size={size}
        team={team}
      />
    </Pressable>
  );
}
