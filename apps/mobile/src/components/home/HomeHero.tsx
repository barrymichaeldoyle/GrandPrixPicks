import type { ReactNode } from 'react';
import { Pressable, useWindowDimensions, View as RNView } from 'react-native';

import { api } from '../../integrations/convex/api';
import { useQuery } from '../../integrations/convex/query';
import { READABLE_MAX_WIDTH } from '../../lib/layout';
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
  const { width, fontScale } = useWindowDimensions();
  const room = Math.min(width, READABLE_MAX_WIDTH) - 32;
  // Rubik Black is a little under 0.62 of its size per letter.
  const fits = Math.max(22, room / (children.length * 0.62));
  // Larger text settings scale this up again, so they may only fill the room.
  const size = Math.min(66, fits / Math.min(fontScale, MAX_TEXT_SCALE));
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
        minHeight: 48,
        paddingHorizontal: 16,
        paddingVertical: 6,
      }}
    >
      <FlagImage raceSlug={raceSlug} />
      <Text
        adjustsFontSizeToFit
        className="shrink text-[18px] leading-[22px] font-black text-ink"
        numberOfLines={1}
        // The countdown ticks, and must not make the pill twitch.
        style={{ fontVariant: ['tabular-nums'] }}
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

/** The circuit with the viewer's own helmet on it, or a yellow one. */
export function HeroCircuit({
  raceSlug,
  maxHeight,
}: {
  raceSlug: string;
  maxHeight?: number;
}) {
  const { convexEnabled } = useMobileConfig();
  const me = useQuery(api.users.me, convexEnabled ? {} : 'skip');
  return (
    <HomeCircuit
      maxHeight={maxHeight}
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
