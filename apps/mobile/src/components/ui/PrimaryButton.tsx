import type { ComponentProps } from 'react';

import { NightButton } from '../night/NightButton';
import type { Ionicons } from './Ionicons';

type PrimaryButtonProps = {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  /** Trailing Ionicons glyph. None by default: the label says it. */
  icon?: ComponentProps<typeof Ionicons>['name'] | null;
};

/** The one thing to do on a screen. `NightButton` has the other tones. */
export function PrimaryButton({
  label,
  onPress,
  disabled = false,
  icon = null,
}: PrimaryButtonProps) {
  return (
    <NightButton
      disabled={disabled}
      icon={icon}
      label={label}
      onPress={onPress}
    />
  );
}
