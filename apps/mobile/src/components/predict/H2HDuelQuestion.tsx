import type { ReactNode } from 'react';
import { useEffect } from 'react';
import {
  Pressable as RNPressable,
  useWindowDimensions,
  View as RNView,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAnnounceOnIOS } from '../../lib/announce';
import { EDITOR_CHROME_HEIGHT } from '../../lib/editorScroll';
import { getTeamFill } from '../../lib/teamColors';
import { useArtScale, useColumnWidth } from '../../lib/useLayoutClass';
import { colors } from '../../theme/tokens';
import { Text, View } from '../../tw';
import { FADES_AS_ONE } from '../night/fade';
import { DriverHelmet } from '../night/Helmet';
import { Slab } from '../night/Slab';
import { NationalityFlag } from '../ui/FlagImage';

export type H2HDuelDriver = {
  _id: string;
  code: string;
  displayName?: string | null;
  number?: number | null;
  team?: string | null;
  nationality?: string | null;
};

export type H2HDuelMatchup = {
  _id: string;
  team: string;
  driver1: H2HDuelDriver;
  driver2: H2HDuelDriver;
};

/**
 * How long an answered duel holds before the surface that asked it moves on.
 * Same beat as web's `DUEL_CONFIRM_HOLD_MS`: closing under the pick animation
 * made the decision end in a blink.
 */
export const DUEL_CONFIRM_HOLD_MS = 620;

const CARD_GAP = 14;
const SIDE_PADDING = 16;
/** Everything else on the duel screen: progress row, gaps and form guide. */
const OTHER_PARTS = 240;

/**
 * One team-mate battle: two big cards in the team's colour. Tap the driver who
 * finishes ahead; they grow and smile, their team-mate shrinks and does not.
 *
 * The title over it ("Who wins?") belongs to the editor, so nothing here
 * repeats it.
 */
export function H2HDuelQuestion({
  matchup,
  selectedDriverId,
  topFivePositions,
  onPick,
  status,
  insight,
  disabled = false,
}: {
  matchup: H2HDuelMatchup;
  selectedDriverId?: string;
  /** Top 5 slot (1-5) per driver, so the duel shows what you already called. */
  topFivePositions?: Record<string, number | undefined>;
  onPick: (driverId: string) => void;
  /** What happened when you tapped. */
  status?: ReactNode;
  /**
   * The form guide under the cards (`H2HDuelFormGuide`). Owned by the caller
   * because it needs the race this question does not know about.
   */
  insight?: ReactNode;
  disabled?: boolean;
}) {
  useAnnounceOnIOS(typeof status === 'string' ? status : null);
  const window = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const width = useColumnWidth() - SIDE_PADDING * 2;
  const scale = useArtScale();
  const versus = Math.round(62 * scale);
  const cardWidth = (width - CARD_GAP) / 2;
  const room =
    window.height -
    insets.top -
    insets.bottom -
    EDITOR_CHROME_HEIGHT -
    OTHER_PARTS;
  const cardHeight = Math.min(430 * scale, Math.max(240, room));

  return (
    <View className="gap-6">
      <RNView
        style={{ flexDirection: 'row', gap: CARD_GAP, height: cardHeight }}
      >
        {[matchup.driver1, matchup.driver2].map((driver) => (
          <DuelCard
            disabled={disabled}
            driver={driver}
            height={cardHeight}
            // A new battle is new cards, so they pop in.
            key={driver._id}
            lost={
              selectedDriverId !== undefined && selectedDriverId !== driver._id
            }
            onPress={() => onPick(driver._id)}
            teamFallback={matchup.team}
            topFivePosition={topFivePositions?.[driver._id]}
            scale={scale}
            width={cardWidth}
            won={selectedDriverId === driver._id}
          />
        ))}
        <RNView
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          pointerEvents="none"
          style={{
            alignItems: 'center',
            backgroundColor: colors.accent,
            borderColor: colors.ink,
            borderRadius: versus / 2,
            borderWidth: 5,
            height: versus,
            justifyContent: 'center',
            left: (width - versus) / 2,
            position: 'absolute',
            top: (cardHeight - versus) / 2,
            width: versus,
          }}
        >
          <Text
            className="font-black text-ink"
            maxFontSizeMultiplier={1.1}
            style={{ fontSize: 23 * scale, lineHeight: 27 * scale }}
          >
            vs
          </Text>
        </RNView>
      </RNView>

      {insight ?? null}

      {status !== undefined ? (
        <View
          accessibilityLiveRegion="polite"
          className="min-h-6 flex-row items-center justify-center"
        >
          {typeof status === 'string' ? (
            <Text className="text-foreground text-center text-[17px] font-bold">
              {status}
            </Text>
          ) : (
            status
          )}
        </View>
      ) : null}
    </View>
  );
}

const POP = { stiffness: 420, damping: 22, mass: 0.8 };

/**
 * One side of a duel. Not exported, for the same reason as on web: every
 * surface that asks a duel goes through `H2HDuelQuestion`.
 */
function DuelCard({
  driver,
  teamFallback,
  won,
  lost,
  topFivePosition,
  onPress,
  scale,
  width,
  height,
  disabled,
}: {
  driver: H2HDuelDriver;
  teamFallback: string;
  won: boolean;
  lost: boolean;
  topFivePosition?: number;
  onPress: () => void;
  /** 1 on a phone. */
  scale: number;
  width: number;
  height: number;
  disabled: boolean;
}) {
  const reduceMotion = useReducedMotion();
  const team = driver.team ?? teamFallback;
  const { fill, ink } = getTeamFill(team);
  const codeSize = Math.min(84 * scale, width * 0.32, height * 0.3);
  const name = driver.displayName ?? driver.code;
  const surname = name.split(' ').slice(1).join(' ') || name;

  const shown = useSharedValue(reduceMotion ? 1 : 0);
  /** 1 won, -1 lost, 0 still to be called. */
  const target = won ? 1 : lost ? -1 : 0;
  const outcome = useSharedValue(target);

  useEffect(() => {
    if (!reduceMotion) {
      shown.set(withSpring(1, POP));
    }
  }, [reduceMotion, shown]);
  useEffect(() => {
    outcome.set(reduceMotion ? target : withSpring(target, POP));
  }, [outcome, reduceMotion, target]);

  const style = useAnimatedStyle(() => {
    const up = Math.max(0, outcome.value);
    const down = Math.max(0, -outcome.value);
    return {
      opacity: Math.min(1, shown.value * 1.4) * (1 - Math.min(1, down) * 0.5),
      transform: [
        {
          scale: (0.86 + shown.value * 0.14) * (1 + up * 0.04 - down * 0.1),
        },
        { rotate: `${up * -2}deg` },
      ],
    };
  });

  return (
    <Animated.View {...FADES_AS_ONE} style={[{ height, width }, style]}>
      <RNPressable
        accessibilityLabel={`Pick ${name}${topFivePosition ? `, your P${topFivePosition}` : ''}`}
        accessibilityRole="button"
        accessibilityState={{ selected: won, disabled }}
        disabled={disabled}
        onPress={onPress}
        style={{ flex: 1 }}
      >
        {({ pressed }) => (
          <Slab
            borderWidth={5}
            color={fill}
            depth={12}
            faceStyle={{
              alignItems: 'center',
              gap: 10,
              justifyContent: 'center',
              paddingHorizontal: 6,
            }}
            pressed={pressed}
            radius={28}
            style={{ flex: 1 }}
          >
            <DriverHelmet
              code={driver.code}
              mood={won ? 'happy' : lost ? 'sad' : 'ok'}
              number={driver.number}
              size={Math.min(190 * scale, width * 0.66, height * 0.42)}
              team={team}
            />
            <Text
              adjustsFontSizeToFit
              className="text-center font-black"
              maxFontSizeMultiplier={1.05}
              numberOfLines={1}
              style={{
                color: ink,
                fontSize: codeSize,
                letterSpacing: -2,
                lineHeight: codeSize * 1.08,
              }}
            >
              {driver.code}
            </Text>
            <RNView
              style={{
                alignItems: 'center',
                flexDirection: 'row',
                gap: 7,
                maxWidth: '100%',
              }}
            >
              {driver.nationality ? (
                <NationalityFlag
                  code={driver.nationality}
                  width={Math.round(30 * scale)}
                />
              ) : null}
              <Text
                className="shrink font-bold"
                numberOfLines={1}
                style={{
                  color: ink,
                  fontSize: 17 * scale,
                  lineHeight: 21 * scale,
                }}
              >
                {surname}
              </Text>
            </RNView>
            {/* If you already put this driver in your Top 5, say so here. */}
            {topFivePosition ? (
              <RNView
                style={{
                  backgroundColor: colors.text,
                  borderColor: colors.ink,
                  borderRadius: 99,
                  borderWidth: 3,
                  paddingHorizontal: 9,
                  paddingVertical: 2,
                  position: 'absolute',
                  top: 10,
                }}
              >
                <Text
                  className="font-black text-ink"
                  maxFontSizeMultiplier={1.1}
                  style={{ fontSize: 14 }}
                >
                  Your P{topFivePosition}
                </Text>
              </RNView>
            ) : null}
          </Slab>
        )}
      </RNPressable>
    </Animated.View>
  );
}
