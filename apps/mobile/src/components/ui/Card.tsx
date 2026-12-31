import type { ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';

import { View } from '../../tw';

type CardProps = {
  children: ReactNode;
  elevated?: boolean;
  style?: StyleProp<ViewStyle>;
};

/** A feed block: one panel standing on the night. Never put one in another. */
export function Card({ children, elevated = false, style }: CardProps) {
  return (
    <View
      className={`mx-3 my-1.5 gap-3 overflow-hidden rounded-2xl border-4 border-ink p-4 ${
        elevated ? 'bg-row-hover' : 'bg-panel'
      }`}
      style={style}
    >
      {children}
    </View>
  );
}
