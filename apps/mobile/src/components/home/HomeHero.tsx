import type { ReactNode } from 'react';
import { Pressable, useWindowDimensions, View as RNView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { api } from '../../integrations/convex/api';
import { useQuery } from '../../integrations/convex/query';
import {
  useArtScale,
  useColumnWidth,
  useLayoutClass,
} from '../../lib/useLayoutClass';
import { useMobileConfig } from '../../providers/mobile-config';
import { colors } from '../../theme/tokens';
import { MAX_TEXT_SCALE, Text, View } from '../../tw';
import { Helmet, PlayerHelmet } from '../night/Helmet';
import { FlagImage } from '../ui/FlagImage';
import { Ionicons } from '../ui/Ionicons';
import { NightTitle } from '../ui/Night';
import { HomeCircuit } from './HomeCircuit';

/** The top of Home: the race's name, as big as it fits on one line. */
export function HeroTitle({ children }: { children: string }) {
  const { fontScale } = useWindowDimensions();
  const room = useColumnWidth() - 32;
  const scale = useArtScale();
  // Rubik Black is a little under 0.62 of its size per letter.
  const fits = Math.max(22, room / (children.length * 0.62));
  // Larger text settings scale this up again, so they may only fill the room.
  const size = Math.min(66 * scale, fits / Math.min(fontScale, MAX_TEXT_SCALE));
  return (
    <View className="items-center">
      <NightTitle size={Math.floor(size)}>{children}</NightTitle>
    </View>
  );
}

/** The cream pill under it: the host's flag and one fact. */
export function HeroPill({
  raceSlug,
  children,
  accessibilityLabel,
  onPress,
}: {
  raceSlug: string;
  children: ReactNode;
  accessibilityLabel?: string;
  /** Opens the race. Without it the pill only informs. */
  onPress?: () => void;
}) {
  const scale = Math.min(1.3, useArtScale());
  const pill = (
    <RNView
      style={{
        alignItems: 'center',
        backgroundColor: colors.text,
        borderColor: colors.ink,
        borderRadius: 99,
        borderWidth: 4,
        flexDirection: 'row',
        gap: 9,
        minHeight: 48 * scale,
        paddingHorizontal: 16 * scale,
        paddingVertical: 6,
      }}
    >
      <FlagImage raceSlug={raceSlug} />
      <Text
        adjustsFontSizeToFit
        className="shrink font-black text-ink"
        numberOfLines={1}
        // The countdown ticks, and must not make the pill twitch.
        style={{
          fontSize: 18 * scale,
          fontVariant: ['tabular-nums'],
          lineHeight: 22 * scale,
        }}
      >
        {children}
      </Text>
      {onPress ? (
        <Ionicons color={colors.ink} name="chevron-forward" size={17} />
      ) : null}
    </RNView>
  );
  return (
    <View className="items-center">
      {onPress ? (
        <Pressable
          accessibilityLabel={accessibilityLabel}
          accessibilityRole="button"
          onPress={onPress}
          style={({ pressed }) => ({ opacity: pressed ? 0.8 : 1 })}
        >
          {pill}
        </Pressable>
      ) : (
        pill
      )}
    </View>
  );
}

/** The rest of Home's first screen: the bars, the lights, the name, a button. */
const HERO_OTHER_PARTS = 500;

/**
 * The circuit with the viewer's own helmet on it, or a yellow one. In a big
 * window it takes the height the rest of the hero leaves it.
 */
export function HeroCircuit({
  raceSlug,
  maxHeight = 300,
}: {
  raceSlug: string;
  /** On a phone. */
  maxHeight?: number;
}) {
  const { height } = useWindowDimensions();
  const { bottom, top } = useSafeAreaInsets();
  const phone = useLayoutClass() === 'compact';
  const { convexEnabled } = useMobileConfig();
  const me = useQuery(api.users.me, convexEnabled ? {} : 'skip');
  return (
    <HomeCircuit
      maxHeight={
        phone
          ? maxHeight
          : Math.min(
              480,
              Math.max(200, height - top - bottom - HERO_OTHER_PARTS),
            )
      }
      raceSlug={raceSlug}
      rider={(size) =>
        me ? (
          <PlayerHelmet player={{ ...me, userId: me._id }} size={size} />
        ) : (
          <Helmet fill={colors.accent} size={size} />
        )
      }
    />
  );
}
