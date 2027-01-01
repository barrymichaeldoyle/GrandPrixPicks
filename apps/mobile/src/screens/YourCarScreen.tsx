import { PAINTS } from '@grandprixpicks/shared/playerPaint';
import { useNavigation } from '@react-navigation/native';
import { useState } from 'react';
// The raw Pressable: a swatch's look comes from `pressed`, not from a class.
import {
  Pressable as NativePressable,
  useWindowDimensions,
} from 'react-native';
import {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { NightPlayer } from '../components/night/Helmet';
import { NightScreen } from '../components/night/NightBackdrop';
import { NightButton } from '../components/night/NightButton';
import { PillSwitch } from '../components/night/PillSwitch';
import { Slab } from '../components/night/Slab';
import { SignedOutState } from '../components/SignedOutState';
import { LoadingScreen } from '../components/ui/LoadingScreen';
import { NightTitle } from '../components/ui/Night';
import { AccessoryPicker } from '../components/yourCar/AccessoryPicker';
import { CarStand } from '../components/yourCar/CarStand';
import { useAccessory } from '../components/yourCar/useAccessory';
import type { CarPart } from '../components/yourCar/useCarColors';
import { useCarColors } from '../components/yourCar/useCarColors';
import { api } from '../integrations/convex/api';
import { useQuery } from '../integrations/convex/query';
import {
  editorColumnWidth,
  PAIRED_COLUMNS,
  READABLE_MAX_WIDTH,
} from '../lib/layout';
import { useIsSignedIn } from '../lib/useIsSignedIn';
import { useContentWidth, useLayoutClass } from '../lib/useLayoutClass';
import { useMobileConfig } from '../providers/mobile-config';
import { colors } from '../theme/tokens';
import { Pressable, ScrollView, View } from '../tw';

const PARTS = [
  { value: 'helmet', label: 'Helmet' },
  { value: 'car', label: 'Car' },
  { value: 'extras', label: 'Extras' },
] as const;

const ROWS = [PAINTS.slice(0, 6), PAINTS.slice(6)];

/** Where a player paints their helmet and car, and picks what they wear. Every pick saves itself. */
export function YourCarScreen() {
  const { convexEnabled } = useMobileConfig();
  const isSignedIn = useIsSignedIn();
  const { top } = useSafeAreaInsets();
  const navigation = useNavigation();
  const window = useWindowDimensions();
  // The car beside its paints in a big window on its side, over them in every
  // other.
  const beside =
    useLayoutClass() === 'expanded' && window.width > window.height;
  const me = useQuery(api.users.me, convexEnabled && isSignedIn ? {} : 'skip');

  return (
    <NightScreen variant="full">
      <View
        className="flex-row items-center justify-center px-4"
        style={{
          alignSelf: 'center',
          marginTop: top + 6,
          maxWidth: beside ? PAIRED_COLUMNS.maxWidth : READABLE_MAX_WIDTH,
          minHeight: 56,
          width: '100%',
        }}
      >
        <View className="absolute left-4">
          <NightButton
            accessibilityLabel="Back"
            icon="chevron-back"
            onPress={() => navigation.goBack()}
            size="sm"
            tone="cream"
          />
        </View>
        <NightTitle numberOfLines={1} size={36}>
          Your car
        </NightTitle>
      </View>
      {!isSignedIn ? (
        <SignedOutState
          description="Sign in to choose your colours."
          title="Paint your car"
        />
      ) : me ? (
        <CarEditor
          beside={beside}
          onDone={() => navigation.goBack()}
          player={{
            userId: me._id,
            helmetColor: me.helmetColor,
            carColor: me.carColor,
            accessory: me.accessory,
          }}
        />
      ) : (
        <LoadingScreen />
      )}
    </NightScreen>
  );
}

/** The controls keep a phone's width: swatches the size of plates are no use. */
const CONTROLS_WIDTH = 440;

function CarEditor({
  beside,
  player,
  onDone,
}: {
  beside: boolean;
  player: NightPlayer;
  onDone: () => void;
}) {
  const [part, setPart] = useState<CarPart | 'extras'>('helmet');
  const { paints, paint } = useCarColors(player);
  const { owned, worn, wear } = useAccessory(player);
  const shown = {
    userId: player.userId,
    helmetColor: paints.helmet,
    carColor: paints.car,
    accessory: worn,
  };
  const { bottom } = useSafeAreaInsets();
  // In a big upright window the car and its paints stay together, in the
  // middle, instead of at opposite ends of the screen.
  const tall = useLayoutClass() !== 'compact' && !beside;
  const column = editorColumnWidth(useContentWidth());
  const reduceMotion = useReducedMotion();
  const nudge = useSharedValue(0);
  // New paint makes the car roll forward and settle back on its stand.
  const rolling = useAnimatedStyle(() => ({
    transform: [{ translateX: nudge.value }],
  }));

  function choose(part: CarPart, color: (typeof PAINTS)[number]['id']) {
    if (paints[part] !== color && !reduceMotion) {
      nudge.set(
        withSequence(
          withTiming(10, { duration: 110 }),
          withSpring(0, { damping: 9, stiffness: 220 }),
        ),
      );
    }
    void paint(part, color);
  }

  return (
    <ScrollView
      className="flex-1"
      contentContainerStyle={{
        alignItems: 'center',
        alignSelf: 'center',
        flexDirection: beside ? 'row' : 'column',
        flexGrow: 1,
        gap: beside ? 40 : tall ? 24 : 0,
        justifyContent: tall ? 'center' : undefined,
        maxWidth: beside ? PAIRED_COLUMNS.maxWidth : column,
        paddingBottom: Math.max(16, bottom ? 12 : 16),
        paddingHorizontal: 16,
        width: '100%',
      }}
    >
      <View
        className={`min-h-[230px] justify-center py-6 ${beside ? 'flex-1' : tall ? 'w-full' : 'w-full grow'}`}
      >
        <CarStand carStyle={rolling} player={shown}>
          {/* Shortcuts for a finger. The switch below does the same job, so
              VoiceOver is not given two of each. */}
          <Pressable
            accessibilityElementsHidden
            accessible={false}
            className="absolute inset-x-0 bottom-0 h-3/4"
            importantForAccessibility="no-hide-descendants"
            onPress={() => setPart('car')}
            testID="paint-car"
          />
          <Pressable
            accessibilityElementsHidden
            accessible={false}
            className="absolute top-0 left-[31%] h-[52%] w-[27%]"
            importantForAccessibility="no-hide-descendants"
            onPress={() => setPart('helmet')}
            testID="paint-helmet"
          />
        </CarStand>
      </View>

      <View
        style={{
          maxWidth: CONTROLS_WIDTH - 32,
          width: beside ? '42%' : '100%',
        }}
      >
        <PillSwitch
          accessibilityLabel="What to change"
          onChange={setPart}
          options={PARTS}
          size="lg"
          value={part}
        />

        {part === 'extras' ? (
          <AccessoryPicker
            onWear={(accessory) => void wear(accessory)}
            owned={owned}
            player={shown}
            worn={worn}
          />
        ) : (
          <View
            accessibilityLabel={
              part === 'helmet' ? 'Helmet colour' : 'Car colour'
            }
            accessibilityRole="radiogroup"
            className="mt-4 mb-5 gap-[5px]"
          >
            {ROWS.map((row, index) => (
              <View className="flex-row gap-[5px]" key={index}>
                {row.map((option) => (
                  <Swatch
                    chosen={paints[part] === option.id}
                    hex={option.hex}
                    key={option.id}
                    label={option.label}
                    onPress={() => choose(part, option.id)}
                  />
                ))}
              </View>
            ))}
          </View>
        )}

        <NightButton label="Done" onPress={onDone} size="lg" />
      </View>
    </ScrollView>
  );
}

function Swatch({
  hex,
  label,
  chosen,
  onPress,
}: {
  hex: string;
  label: string;
  chosen: boolean;
  onPress: () => void;
}) {
  return (
    <NativePressable
      accessibilityLabel={label}
      accessibilityRole="radio"
      accessibilityState={{ checked: chosen }}
      onPress={onPress}
      // The cream ring is drawn in this padding, so choosing moves nothing.
      style={{
        aspectRatio: 1,
        backgroundColor: chosen ? colors.text : 'transparent',
        borderRadius: 19,
        flex: 1,
        padding: chosen ? 3 : 4,
        transform: [{ scale: chosen ? 1.08 : 1 }],
      }}
    >
      {({ pressed }) => (
        <Slab
          color={hex}
          depth={7}
          pressed={pressed}
          radius={16}
          style={{ flex: 1 }}
        />
      )}
    </NativePressable>
  );
}
