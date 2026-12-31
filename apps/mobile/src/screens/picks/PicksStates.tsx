import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { ScrollViewInstance } from 'react-native';
import { Modal, View as RNView } from 'react-native';
import {
  GestureHandlerRootView,
  ScrollView,
} from 'react-native-gesture-handler';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import {
  SafeAreaProvider,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';

import { NightScreen } from '../../components/night/NightBackdrop';
import { NightButton } from '../../components/night/NightButton';
import { PodiumSlot, type PodiumDriver } from '../../components/night/Podium';
import { NightTitle } from '../../components/ui/Night';
import { PickConfetti } from '../../components/ui/PickConfetti';
import { announce } from '../../lib/announce';
import {
  EDITOR_CHROME_HEIGHT,
  EditorScrollToTop,
} from '../../lib/editorScroll';
import { editorColumnWidth } from '../../lib/layout';
import {
  ColumnWidth,
  useArtScale,
  useContentWidth,
} from '../../lib/useLayoutClass';
import { ModalToast } from '../../providers/ToastProvider';
import { Text, View } from '../../tw';

/** The same message in the weekend card's place on Home. */
export function NoUpcomingRaceCard() {
  return (
    <View className="items-center px-4 py-8">
      <NightTitle compact>No race to predict</NightTitle>
      <Text className="text-foreground mt-1 text-center text-[16px] leading-[22px]">
        Picks open when the next race is on the calendar.
      </Text>
    </View>
  );
}

/**
 * The full screen every picker opens in: a back button, one title and the
 * night. The body fills the screen, and scrolls only when it does not fit.
 */
export function PickEditorModal({
  title,
  subtitle,
  onClose,
  children,
  scrollEnabled = true,
  celebrate = false,
}: {
  /** Left out, the bar is not drawn and the body owns the screen. */
  title?: string;
  subtitle?: string;
  onClose: () => void;
  children: ReactNode;
  scrollEnabled?: boolean;
  /**
   * Confetti over the editor. A native modal covers the one at the app root,
   * so the "You're in!" screen brings its own.
   */
  celebrate?: boolean;
}) {
  return (
    <Modal
      statusBarTranslucent
      visible
      animationType="slide"
      presentationStyle="fullScreen"
      onRequestClose={onClose}
    >
      {/* RN Modal sits above the app's SafeAreaProvider, so insets are 0
          unless this tree provides its own. */}
      <SafeAreaProvider>
        <GestureHandlerRootView style={{ flex: 1 }}>
          <NightScreen>
            <EditorBody
              onClose={onClose}
              scrollEnabled={scrollEnabled}
              subtitle={subtitle}
              title={title}
            >
              {children}
            </EditorBody>
            {celebrate ? <PickConfetti nonce={1} /> : null}
            <ModalToast />
          </NightScreen>
        </GestureHandlerRootView>
      </SafeAreaProvider>
    </Modal>
  );
}

function EditorBody({
  title,
  subtitle,
  onClose,
  scrollEnabled,
  children,
}: {
  title?: string;
  subtitle?: string;
  onClose: () => void;
  scrollEnabled: boolean;
  children: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const width = editorColumnWidth(useContentWidth());
  const column = {
    alignSelf: 'center',
    maxWidth: width,
    width: '100%',
  } as const;
  const scrollRef = useRef<ScrollViewInstance>(null);
  // Most phones fit the whole picker. Then nothing scrolls under the title,
  // and the spotlight may shine up past the scroll view's edge.
  const [room, setRoom] = useState(0);
  const [needed, setNeeded] = useState(0);
  const fits = needed <= room + 1;

  function scrollToTop() {
    scrollRef.current?.scrollTo({ y: 0, animated: true });
  }

  return (
    <RNView style={{ flex: 1, paddingTop: insets.top }}>
      {/* Full screen at every size, never a page sheet: a sheet's
          swipe-to-dismiss fights the Top 5 drag. In a big window the editor
          is one column in the middle, and everything in it is bigger. */}
      {title ? (
        <View
          className="flex-row items-center gap-2 px-4"
          style={[column, { minHeight: EDITOR_CHROME_HEIGHT }]}
        >
          <NightButton
            accessibilityLabel="Close"
            icon="chevron-back"
            onPress={onClose}
            size="sm"
            tone="cream"
          />
          <View className="min-w-0 flex-1 items-center">
            <NightTitle numberOfLines={1} size={title.length > 12 ? 23 : 34}>
              {title}
            </NightTitle>
            {subtitle ? (
              <Text
                className="text-foreground text-[14px] font-bold"
                numberOfLines={1}
              >
                {subtitle}
              </Text>
            ) : null}
          </View>
          {/* As wide as the button, so the title sits in the middle. */}
          <View className="w-[44px]" />
        </View>
      ) : null}
      <ScrollView
        alwaysBounceVertical={false}
        contentContainerStyle={{
          ...column,
          flexGrow: 1,
          paddingBottom: Math.max(insets.bottom, 16),
          paddingHorizontal: 16,
        }}
        onContentSizeChange={(_, height) => setNeeded(height)}
        onLayout={({ nativeEvent }) => setRoom(nativeEvent.layout.height)}
        ref={scrollRef}
        scrollEnabled={scrollEnabled}
        showsVerticalScrollIndicator={false}
        style={{ overflow: fits ? 'visible' : 'hidden' }}
      >
        <EditorScrollToTop.Provider value={scrollToTop}>
          <ColumnWidth.Provider value={width}>{children}</ColumnWidth.Provider>
        </EditorScrollToTop.Provider>
      </ScrollView>
    </RNView>
  );
}

/** One happy driver on their block, hopping in turn from fifth to first. */
function HoppingSlot({
  driver,
  index,
  height,
  scale,
}: {
  driver: PodiumDriver;
  index: number;
  height: number;
  scale: number;
}) {
  const reduceMotion = useReducedMotion();
  const hop = useSharedValue(0);

  useEffect(() => {
    if (reduceMotion) {
      return;
    }
    hop.set(
      withDelay(
        250 + (4 - index) * 90,
        withSequence(
          withTiming(1, { duration: 190, easing: Easing.out(Easing.quad) }),
          withSpring(0, { damping: 8, stiffness: 240 }),
        ),
      ),
    );
  }, [hop, index, reduceMotion]);

  const style = useAnimatedStyle(() => ({
    transform: [
      { translateY: hop.value * -26 },
      { rotate: `${hop.value * 7}deg` },
    ],
  }));

  return (
    <PodiumSlot
      driver={{ ...driver, mood: 'happy' }}
      height={height}
      position={index + 1}
      scale={scale}
      renderHelmet={(helmet) => (
        <Animated.View style={style}>{helmet}</Animated.View>
      )}
    />
  );
}

const DONE_BLOCKS = [156, 142, 130, 119, 110];

/** The end of a card: the five you picked, pleased about it. */
export function PicksDone({
  title = 'You’re in!',
  drivers,
  onDone,
}: {
  title?: string;
  drivers: ReadonlyArray<PodiumDriver>;
  onDone: () => void;
}) {
  const scale = useArtScale();
  useEffect(() => {
    announce(title);
    // Once, when the screen opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <View className="grow">
      <View className="grow items-center justify-center gap-14">
        <NightTitle size={(title.length > 12 ? 40 : 60) * scale}>
          {title}
        </NightTitle>
        <View
          accessibilityLabel={drivers
            .map((driver, index) => `P${index + 1} ${driver.code}`)
            .join(', ')}
          accessible
          className="w-full flex-row items-end gap-[6px]"
        >
          {drivers.map((driver, index) => (
            <View className="min-w-0 flex-1" key={driver.code}>
              <HoppingSlot
                driver={driver}
                height={Math.round((DONE_BLOCKS[index] ?? 110) * scale)}
                scale={scale}
                index={index}
              />
            </View>
          ))}
        </View>
      </View>
      <NightButton label="Done" onPress={onDone} size="lg" />
    </View>
  );
}
