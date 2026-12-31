import { useEffect } from 'react';
import { AccessibilityInfo, useWindowDimensions, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  interpolate,
  SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { colors } from '../../theme/tokens';

const PARTICLE_COUNT = 90;
const DURATION_MS = 3200;
/** How far above the top edge a piece starts, so none pops into view. */
const START_ABOVE = 24;
const palette = [
  colors.accent,
  colors.resultExact,
  colors.resultNear,
  colors.resultMiss,
  colors.text,
];

type Particle = {
  color: string;
  /** Start column, as a fraction of the window width. */
  x: number;
  /** Fractions of the whole run: when the piece drops, and how long it falls. */
  delay: number;
  fall: number;
  /** How far down the window it gets before it has faded out. */
  reach: number;
  drift: number;
  size: number;
  rotation: number;
  wobble: number;
};

// A repeatable spread keeps each render stable while still looking scattered.
function pseudoRandom(index: number, salt: number) {
  const value = Math.sin(index * 12.9898 + salt * 78.233) * 43758.5453;
  return value - Math.floor(value);
}

const particles: Particle[] = Array.from(
  { length: PARTICLE_COUNT },
  (_, index) => ({
    color: palette[index % palette.length],
    x: pseudoRandom(index, 1),
    delay: pseudoRandom(index, 2) * 0.35,
    fall: 0.5 + pseudoRandom(index, 6) * 0.15,
    reach: 0.7 + pseudoRandom(index, 7) * 0.4,
    drift: (pseudoRandom(index, 8) - 0.5) * 0.18,
    size: 0.7 + pseudoRandom(index, 3) * 0.55,
    rotation: (pseudoRandom(index, 4) > 0.5 ? 1 : -1) * 720,
    wobble: pseudoRandom(index, 5) * Math.PI * 2,
  }),
);

function ConfettiParticle({
  particle,
  progress,
  width,
  height,
}: {
  particle: Particle;
  progress: SharedValue<number>;
  width: number;
  height: number;
}) {
  const style = useAnimatedStyle(() => {
    const time = Math.min(
      1,
      Math.max(0, (progress.value - particle.delay) / particle.fall),
    );
    // Starts at a fall, then picks up a little speed.
    const fallen = time * (0.65 + 0.35 * time);
    const wobble = Math.sin(time * Math.PI * 6 + particle.wobble) * 14;

    return {
      opacity: interpolate(time, [0, 0.02, 0.75, 1], [0, 1, 1, 0]),
      transform: [
        { translateX: particle.drift * width * time + wobble },
        { translateY: (height * particle.reach + START_ABOVE) * fallen },
        { rotate: `${particle.rotation * time}deg` },
        {
          scaleY: Math.max(
            0.12,
            Math.abs(Math.cos(time * Math.PI * 5 + particle.wobble)),
          ),
        },
      ],
    };
  });

  return (
    <Animated.View
      style={[
        {
          position: 'absolute',
          top: -START_ABOVE,
          left: width * particle.x,
          width: 10 * particle.size,
          height: 14 * particle.size,
          borderRadius: 1,
          backgroundColor: particle.color,
        },
        style,
      ]}
    />
  );
}

export function PickConfetti({ nonce }: { nonce: number }) {
  const progress = useSharedValue(1);
  const { width, height } = useWindowDimensions();

  useEffect(() => {
    let cancelled = false;
    void AccessibilityInfo.isReduceMotionEnabled().then((reduced) => {
      if (reduced || cancelled || !nonce) {
        return;
      }
      progress.value = 0;
      progress.value = withTiming(1, {
        duration: DURATION_MS,
        easing: Easing.linear,
      });
    });
    return () => {
      cancelled = true;
      cancelAnimation(progress);
    };
  }, [nonce, progress]);

  return (
    <View
      pointerEvents="none"
      accessible={false}
      style={{ position: 'absolute', inset: 0, overflow: 'hidden' }}
    >
      {particles.map((particle, index) => (
        <ConfettiParticle
          key={index}
          particle={particle}
          progress={progress}
          width={width}
          height={height}
        />
      ))}
    </View>
  );
}
