import type { HelmetMood } from '@grandprixpicks/shared/gridArt';
import type { ReactElement, ReactNode } from 'react';
import { memo } from 'react';
import { Pressable, View } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';

import { getTeamFill } from '../../lib/teamColors';
import { useArtScale } from '../../lib/useLayoutClass';
import { colors } from '../../theme/tokens';
import { Text } from '../../tw';
import { NationalityFlag } from '../ui/FlagImage';
import { DriverHelmet } from './Helmet';
import { PointsBall } from './PointsBall';
import { Slab } from './Slab';

export type PodiumDriver = {
  code: string;
  team?: string | null;
  nationality?: string | null;
  mood?: HelmetMood;
  /** The points this pick scored, in a ball over the helmet. */
  points?: number | null;
};

export type PodiumSlotState = 'empty' | 'next' | 'filled';

const EMPTY_FILL = '#2c291b';
const SPOTLIGHT = 190;

/** A cone of light standing on the block. */
function Spotlight({ wide = false }: { wide?: boolean }) {
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
      style={{
        // Stops at the top of the block, which the helmet box overlaps.
        bottom: wide ? 0 : 9,
        left: wide ? '-26%' : '-14%',
        position: 'absolute',
        right: wide ? '-26%' : '-14%',
        top: wide ? -60 : -SPOTLIGHT,
      }}
    >
      <Svg
        height="100%"
        preserveAspectRatio="none"
        viewBox="0 0 100 100"
        width="100%"
      >
        <Defs>
          <LinearGradient id="spot" x1="0" x2="0" y1="0" y2="1">
            <Stop offset="0" stopColor={colors.accent} stopOpacity={0} />
            <Stop offset="1" stopColor={colors.accent} stopOpacity={0.38} />
          </LinearGradient>
        </Defs>
        <Path d="M39 0H61L100 100H0Z" fill="url(#spot)" />
      </Svg>
    </View>
  );
}

/**
 * One block of the podium. Empty, next (yellow, under a spotlight) or a driver
 * standing on it. `large` is the winner's block on a three-step podium.
 */
export const PodiumSlot = memo(function PodiumSlot({
  position,
  driver,
  state = driver ? 'filled' : 'empty',
  height = 130,
  scale = 1,
  large = false,
  spotlight = false,
  onPress,
  accessibilityLabel,
  renderHelmet,
}: {
  position: number;
  driver?: PodiumDriver | null;
  state?: PodiumSlotState;
  /** Height of the block, without the helmet. */
  height?: number;
  /** Of what is written on the block. 1 on a phone. */
  scale?: number;
  large?: boolean;
  /** Light on a filled block. `next` always has it. */
  spotlight?: boolean;
  onPress?: () => void;
  accessibilityLabel?: string;
  /** Wraps the helmet, so the picker can fly it in from the tray. */
  renderHelmet?: (helmet: ReactElement) => ReactNode;
}) {
  const team = driver ? getTeamFill(driver.team) : null;
  const next = state === 'next';
  const fill = team?.fill ?? (next ? colors.accent : EMPTY_FILL);
  const ink = team?.ink ?? (next ? colors.ink : colors.textMuted);

  const helmet = driver ? (
    <DriverHelmet
      code={driver.code}
      mood={driver.mood}
      size="100%"
      team={driver.team}
    />
  ) : null;

  const content = (
    <>
      {spotlight ? <Spotlight wide /> : null}
      {driver?.points == null ? null : (
        <PointsBall
          points={driver.points}
          size={large ? 'lg' : 'md'}
          style={{ marginBottom: 6 }}
        />
      )}
      {/* The space for a helmet is kept in every state, so a pick landing
          moves nothing around it. */}
      <View
        style={{
          aspectRatio: 100 / 92,
          marginBottom: -9,
          width: '90%',
          zIndex: 1,
        }}
      >
        {next ? <Spotlight /> : null}
        {helmet && renderHelmet ? renderHelmet(helmet) : helmet}
      </View>
      <Slab
        color={fill}
        depth={9}
        faceStyle={{
          alignItems: 'center',
          gap: 5,
          justifyContent: 'center',
          // Keeps a wide code off the outline on narrow phones.
          paddingHorizontal: 3,
          // The helmet stands over the top of the block.
          paddingTop: 7,
        }}
        radius={15}
        style={{ alignSelf: 'stretch', minHeight: height }}
      >
        {driver ? (
          <>
            <Text
              className="font-black"
              maxFontSizeMultiplier={1.1}
              style={{
                color: ink,
                fontSize: 16 * scale,
                lineHeight: 18 * scale,
                opacity: 0.8,
              }}
            >
              {position}
            </Text>
            <Text
              adjustsFontSizeToFit
              className="font-black"
              maxFontSizeMultiplier={1.1}
              numberOfLines={1}
              style={{
                color: ink,
                fontSize: (large ? 33 : 23) * scale,
                letterSpacing: -0.8,
                lineHeight: (large ? 37 : 27) * scale,
              }}
            >
              {driver.code}
            </Text>
            {driver.nationality ? (
              <NationalityFlag
                code={driver.nationality}
                width={Math.round((large ? 34 : 28) * scale)}
              />
            ) : null}
          </>
        ) : (
          <Text
            className="font-black"
            maxFontSizeMultiplier={1.1}
            style={{
              color: ink,
              fontSize: 32 * scale,
              lineHeight: 37 * scale,
            }}
          >
            {position}
          </Text>
        )}
      </Slab>
    </>
  );

  return onPress ? (
    <Pressable
      accessibilityLabel={accessibilityLabel}
      accessibilityRole="button"
      onPress={onPress}
      style={styles.slot}
    >
      {content}
    </Pressable>
  ) : (
    <View style={styles.slot}>{content}</View>
  );
});

const styles = { slot: { alignItems: 'center', width: '100%' } } as const;

const FIVE = [156, 142, 130, 119, 110];

/** Finishing order in, second-first-third out. */
const THREE = [
  { index: 1, height: 122, flex: 1 },
  { index: 0, height: 166, flex: 1.2 },
  { index: 2, height: 110, flex: 1 },
];

type PodiumProps = {
  /** In order, from first. A gap is null. */
  drivers: readonly (PodiumDriver | null | undefined)[];
  /** `five` steps down from first. `three` puts the winner in the middle. */
  layout?: 'five' | 'three';
  /** Index of the slot the next pick goes to. */
  nextIndex?: number | null;
  onPressSlot?: (index: number) => void;
  slotAccessibilityLabel?: (index: number) => string;
};

export const Podium = memo(function Podium({
  drivers,
  layout = 'five',
  nextIndex,
  onPressSlot,
  slotAccessibilityLabel,
}: PodiumProps) {
  const three = layout === 'three';
  const scale = useArtScale();
  const slots = three
    ? THREE
    : FIVE.map((height, index) => ({ index, height, flex: 1 }));
  return (
    <View
      style={{
        alignItems: 'flex-end',
        alignSelf: 'center',
        flexDirection: 'row',
        gap: three ? 9 : 6,
        maxWidth: three ? 400 * scale : undefined,
        width: '100%',
      }}
    >
      {slots.map(({ index, height, flex }) => {
        const driver = drivers[index];
        return (
          <View
            key={index}
            style={{ flex, minWidth: 0, zIndex: index === 0 && three ? -1 : 0 }}
          >
            <PodiumSlot
              accessibilityLabel={slotAccessibilityLabel?.(index)}
              driver={driver}
              height={Math.round(height * scale)}
              scale={scale}
              large={three && index === 0}
              onPress={onPressSlot ? () => onPressSlot(index) : undefined}
              position={index + 1}
              spotlight={three && index === 0}
              state={driver ? 'filled' : index === nextIndex ? 'next' : 'empty'}
            />
          </View>
        );
      })}
    </View>
  );
});
