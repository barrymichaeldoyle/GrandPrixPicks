import { useEffect, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

/** The same slide as web's `Fold`. */
const FOLD_MS = 220;

/**
 * A block that slides open and closed between nothing and its own height.
 *
 * It mounts its children while open or moving. At rest it is an ordinary view,
 * so a story inside it can fold, or the text size change, without this one
 * holding a stale height. A tap halfway through turns it around from where it
 * is, and a block that starts open does not play. Reanimated skips the slide
 * under Reduce Motion.
 *
 * Space above the content goes inside as padding: a parent's `gap` would
 * appear and vanish in one frame.
 */
export function Fold({
  open,
  children,
}: {
  open: boolean;
  children: ReactNode;
}) {
  const [moving, setMoving] = useState(false);
  const [target, setTarget] = useState(open);
  if (target !== open) {
    setTarget(open);
    setMoving(true);
  }

  const progress = useSharedValue(open ? 1 : 0);
  const contentHeight = useSharedValue(0);

  useEffect(() => {
    progress.set(
      withTiming(
        open ? 1 : 0,
        { duration: FOLD_MS, easing: Easing.out(Easing.cubic) },
        (finished) => {
          // A turned-around slide reports unfinished; its replacement settles.
          if (finished) {
            runOnJS(setMoving)(false);
          }
        },
      ),
    );
  }, [open, progress]);

  const sliding = useAnimatedStyle(() => ({
    height: contentHeight.get() * progress.get(),
  }));

  if (!open && !moving) {
    return null;
  }
  return (
    <Animated.View style={moving ? [styles.clip, sliding] : undefined}>
      <View
        onLayout={(event) => {
          contentHeight.set(event.nativeEvent.layout.height);
        }}
        style={moving ? styles.content : undefined}
      >
        {children}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  clip: { overflow: 'hidden' },
  // Out of flow, so the clip's height never squeezes what it measures.
  content: { left: 0, position: 'absolute', right: 0, top: 0 },
});
