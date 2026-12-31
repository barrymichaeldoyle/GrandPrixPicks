import type { ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import Animated from 'react-native-reanimated';
import type { AnimatedStyle } from 'react-native-reanimated';

import { View } from '../../tw';
import { PlayerCar } from '../night/Car';
import type { NightPlayer } from '../night/Helmet';

/** A player's car, big, parked on a stand. */
export function CarStand({
  player,
  carStyle,
  children,
}: {
  player: NightPlayer;
  carStyle?: AnimatedStyle<StyleProp<ViewStyle>>;
  /** Laid over the car, in its own box. */
  children?: ReactNode;
}) {
  return (
    <View style={{ alignItems: 'center', width: '100%' }}>
      <Animated.View
        style={[{ marginBottom: -12, width: '88%', zIndex: 1 }, carStyle]}
      >
        <PlayerCar mood="happy" player={player} size="100%" />
        {children}
      </Animated.View>
      <View className="h-[32px] w-full rounded-[14px] border-4 border-ink bg-row-hover" />
    </View>
  );
}
