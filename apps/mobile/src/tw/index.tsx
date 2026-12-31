import type React from 'react';
import { useContext } from 'react';
import type {
  ScrollViewInstance,
  StyleProp,
  TextInputInstance,
  TextStyle,
  ViewStyle,
} from 'react-native';
import {
  ActivityIndicator as RNActivityIndicator,
  FlatList as RNFlatList,
  Image as RNImage,
  KeyboardAvoidingView as RNKeyboardAvoidingView,
  Modal as RNModal,
  Platform,
  Pressable as RNPressable,
  RefreshControl as RNRefreshControl,
  ScrollView as RNScrollView,
  StyleSheet,
  Text as RNText,
  TextInput as RNTextInput,
  unstable_TextAncestorContext as TextAncestorContext,
  View as RNView,
} from 'react-native';
import { useCssElement } from 'react-native-css';
import Animated from 'react-native-reanimated';

import { rubikStyle } from '../theme/rubik';
import { colors } from '../theme/tokens';
import { useTypography } from '../theme/typography';

type ClassNameProps = { className?: string };

function cssElement<TProps extends object>(
  Component: React.ComponentType<TProps>,
  mapping: Record<string, string> = { className: 'style' },
) {
  function CssElement(props: TProps & ClassNameProps) {
    return useCssElement(Component, props, mapping as never);
  }
  CssElement.displayName = `CSS(${Component.displayName ?? Component.name ?? 'Component'})`;
  return CssElement;
}

export const ActivityIndicator = cssElement(RNActivityIndicator);
export const Image = cssElement(RNImage);
export const KeyboardAvoidingView = cssElement(RNKeyboardAvoidingView);
export const Modal = cssElement(RNModal);
export const Pressable = cssElement(RNPressable);
export const RefreshControl = cssElement(RNRefreshControl);

/**
 * Every string in the app is Rubik, and this is the only place that says so.
 * These sit under `cssElement`, so the class has already become a style by the
 * time they read the weight from it. See `rubikStyle` for what is left alone.
 * Until the faces load the system font shows at its own weight.
 */
function useRubik(style: StyleProp<TextStyle>, nested: boolean) {
  const { fontsLoaded } = useTypography();
  const extra = fontsLoaded
    ? rubikStyle(StyleSheet.flatten(style), nested)
    : null;
  return extra ? [style, extra] : style;
}

function RubikText({ style, ...props }: React.ComponentProps<typeof RNText>) {
  const nested = useContext(TextAncestorContext);
  return <RNText {...props} style={useRubik(style, nested)} />;
}

/**
 * `px-*` becomes `paddingInline`, which Android's text input ignores, so its
 * text sat against the border. It does read `paddingHorizontal`.
 */
function sidePadding(style: StyleProp<TextStyle>): StyleProp<TextStyle> {
  if (Platform.OS !== 'android') {
    return style;
  }
  const flat = StyleSheet.flatten(style);
  return flat?.paddingInline === undefined ||
    flat.paddingHorizontal !== undefined
    ? style
    : [style, { paddingHorizontal: flat.paddingInline }];
}

function RubikTextInput({
  style,
  ...props
}: React.ComponentProps<typeof RNTextInput>) {
  return (
    <RNTextInput {...props} style={useRubik(sidePadding(style), false)} />
  );
}

const CssText = cssElement(RubikText);

/**
 * Default ceiling on Dynamic Type for body text. 1.35 covers every standard
 * iOS size (xxxL is ~1.35x); the accessibility sizes above it scaled labels
 * past the fixed-height chips, pick slots and the 44pt tab chrome, truncating
 * driver codes to one letter. A screen can still pass its own
 * `maxFontSizeMultiplier` (Numeral does, per variant).
 */
export const MAX_TEXT_SCALE = 1.35;

export function Text(props: React.ComponentProps<typeof CssText>) {
  return <CssText maxFontSizeMultiplier={MAX_TEXT_SCALE} {...props} />;
}
// React 19 forwards `ref` as a regular prop through the wrapper, but
// TextInputProps doesn't declare it — widen the type so focus chaining works.
const CssTextInput = cssElement(RubikTextInput) as React.ComponentType<
  React.ComponentProps<typeof RNTextInput> &
    ClassNameProps & { ref?: React.Ref<TextInputInstance> }
>;
export function TextInput(props: React.ComponentProps<typeof CssTextInput>) {
  return (
    <CssTextInput
      // Android only. Left alone, both are the system theme's teal.
      cursorColor={colors.accent}
      maxFontSizeMultiplier={MAX_TEXT_SCALE}
      selectionHandleColor={colors.accent}
      {...props}
    />
  );
}
export const View = cssElement(RNView);
export const AnimatedView = Animated.createAnimatedComponent(View);

/**
 * `contentContainerClassName` and `contentContainerStyle` together. The class
 * becomes `contentContainerStyle`, and an explicit one used to replace it
 * outright: Leaderboard, Notifications and More each passed a bottom padding
 * and lost their `px-4` / `p-4 gap-6`, so rows ran into the screen edge. The
 * explicit style now comes in under another name and is merged over the class.
 */
type ExtraContainerStyle = {
  extraContentContainerStyle?: StyleProp<ViewStyle>;
};

function MergedScrollView({
  contentContainerStyle,
  extraContentContainerStyle,
  ...props
}: React.ComponentProps<typeof RNScrollView> & ExtraContainerStyle) {
  return (
    <RNScrollView
      {...props}
      contentContainerStyle={[
        contentContainerStyle,
        extraContentContainerStyle,
      ]}
    />
  );
}

function MergedFlatList<ItemT>({
  contentContainerStyle,
  extraContentContainerStyle,
  ...props
}: React.ComponentProps<typeof RNFlatList<ItemT>> & ExtraContainerStyle) {
  return (
    <RNFlatList<ItemT>
      {...props}
      contentContainerStyle={[
        contentContainerStyle,
        extraContentContainerStyle,
      ]}
    />
  );
}

export function ScrollView(
  props: React.ComponentProps<typeof RNScrollView> &
    ClassNameProps & {
      contentContainerClassName?: string;
      // Forwarded as a plain prop under React 19, as with TextInput above.
      ref?: React.Ref<ScrollViewInstance>;
    },
) {
  const renderCssElement = useCssElement as (
    component: React.ComponentType<React.ComponentProps<typeof RNScrollView>>,
    elementProps: typeof props,
    configuration: Record<string, string>,
  ) => React.ReactElement;
  const { contentContainerStyle, ...rest } = props;
  return renderCssElement(
    MergedScrollView,
    {
      ...rest,
      extraContentContainerStyle: contentContainerStyle,
    } as typeof props,
    {
      className: 'style',
      contentContainerClassName: 'contentContainerStyle',
    },
  );
}
export function FlatList<ItemT>(
  props: React.ComponentProps<typeof RNFlatList<ItemT>> &
    ClassNameProps & {
      contentContainerClassName?: string;
      columnWrapperClassName?: string;
    },
) {
  const renderCssElement = useCssElement as (
    component: React.ComponentType<
      React.ComponentProps<typeof RNFlatList<ItemT>>
    >,
    elementProps: typeof props,
    configuration: Record<string, string>,
  ) => React.ReactElement;
  const { contentContainerStyle, ...rest } = props;
  return renderCssElement(
    MergedFlatList as React.ComponentType<
      React.ComponentProps<typeof RNFlatList<ItemT>>
    >,
    {
      ...rest,
      extraContentContainerStyle: contentContainerStyle,
    } as typeof props,
    {
      className: 'style',
      contentContainerClassName: 'contentContainerStyle',
      columnWrapperClassName: 'columnWrapperStyle',
    },
  );
}
