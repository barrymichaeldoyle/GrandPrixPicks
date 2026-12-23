import { useRef } from 'react';
import type { ScrollViewInstance } from 'react-native';

import { BroadcastField, BroadcastTitle } from '../../components/ui/Broadcast';
import { EditorScrollToTop } from '../../lib/editorScroll';
import { READABLE_COLUMN } from '../../lib/layout';
import { Modal } from 'react-native';
import {
  SafeAreaProvider,
  SafeAreaView,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';
import {
  GestureHandlerRootView,
  ScrollView,
} from 'react-native-gesture-handler';
import { ModalToast } from '../../providers/ToastProvider';
import { colors } from '../../theme/tokens';
import { Pressable, Text, View } from '../../tw';

/** The same message in the weekend card's place on Home. */
export function NoUpcomingRaceCard() {
  return (
    <View className="mx-4 mt-3 border border-border bg-surface px-4 py-4">
      <Text className="text-foreground text-center text-sm font-semibold">
        No race to predict
      </Text>
      <Text className="text-muted mt-1 text-center text-sm leading-5">
        Picks open when the next race is on the calendar.
      </Text>
    </View>
  );
}

export function PickEditorModal({
  title,
  subtitle,
  onClose,
  children,
  scrollEnabled = true,
  fillBody = false,
}: {
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
  scrollEnabled?: boolean;
  /** Stretch the body to the screen, for a single battle that owns it. */
  fillBody?: boolean;
}) {
  const insets = useSafeAreaInsets();
  const scrollRef = useRef<ScrollViewInstance>(null);

  function scrollToTop() {
    scrollRef.current?.scrollTo({ y: 0, animated: true });
  }

  return (
    <Modal
      statusBarTranslucent
      visible
      animationType="slide"
      presentationStyle="fullScreen"
      onRequestClose={onClose}
    >
      {/* RN Modal sits above the app's SafeAreaProvider, so insets are 0
          unless this tree provides its own. Without that, the title and Close
          draw under the status bar. */}
      <SafeAreaProvider>
        <GestureHandlerRootView style={{ flex: 1 }}>
          <SafeAreaView
            edges={{ top: 'maximum', bottom: 'additive' }}
            style={{
              flex: 1,
              paddingTop: insets.top,
              backgroundColor: colors.page,
            }}
          >
            {/* Full screen at every size, never a page sheet: a sheet's
                swipe-to-dismiss fights the Top 5 drag. On a tablet the editor
                keeps a phone's column in the middle of it instead. */}
            <View
              className="flex-row items-center justify-between gap-2 overflow-hidden px-4 py-3"
              style={READABLE_COLUMN}
            >
              <BroadcastField />
              <View className="flex-1">
                <BroadcastTitle compact>{title}</BroadcastTitle>
                {subtitle ? (
                  <Text className="mt-1 text-sm text-white">{subtitle}</Text>
                ) : null}
              </View>
              <Pressable
                accessibilityRole="button"
                onPress={onClose}
                className="min-h-11 justify-center px-3"
              >
                <Text className="text-sm font-bold text-white">Close</Text>
              </Pressable>
            </View>
            <ScrollView
              ref={scrollRef}
              scrollEnabled={scrollEnabled}
              contentContainerStyle={{
                ...READABLE_COLUMN,
                padding: 16,
                paddingBottom: 40,
                flexGrow: fillBody ? 1 : undefined,
              }}
            >
              <EditorScrollToTop.Provider value={scrollToTop}>
                {children}
              </EditorScrollToTop.Provider>
            </ScrollView>
            <ModalToast />
          </SafeAreaView>
        </GestureHandlerRootView>
      </SafeAreaProvider>
    </Modal>
  );
}
