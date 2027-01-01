import { Pressable, Text, View } from '../../tw';

/**
 * A small either/or switch, as wide as its words. It sits beside a heading or
 * alone in the middle of a screen; a full-width filter is `SegmentedTabs`.
 */
export function PillSwitch<T extends string>({
  options,
  value,
  onChange,
  accessibilityLabel,
  size = 'sm',
}: {
  options: readonly { value: T; label: string; accessibilityLabel?: string }[];
  value: T;
  onChange: (value: T) => void;
  accessibilityLabel: string;
  /** `xs` is for two switches on one row of a narrow screen. */
  size?: 'xs' | 'sm' | 'lg';
}) {
  const text =
    size === 'lg'
      ? 'text-[19px] leading-[23px]'
      : size === 'sm'
        ? 'text-[15px] leading-[19px]'
        : 'text-[14px] leading-[18px]';
  return (
    <View
      accessibilityLabel={accessibilityLabel}
      accessibilityRole="tablist"
      className="shrink flex-row self-center rounded-[18px] border-4 border-ink bg-panel-deep p-[3px]"
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <Pressable
            accessibilityLabel={option.accessibilityLabel}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            className={`shrink items-center justify-center rounded-[11px] ${
              size === 'lg'
                ? 'min-h-[44px] px-5'
                : size === 'sm'
                  ? 'min-h-[36px] px-2.5'
                  : 'min-h-[36px] px-2'
            } ${
              // Both states carry an `active:` class: see `nightRow`.
              active ? 'bg-foreground active:bg-foreground' : 'active:bg-panel'
            }`}
            hitSlop={size === 'lg' ? undefined : { top: 8, bottom: 8 }}
            key={option.value}
            onPress={() => onChange(option.value)}
          >
            <Text
              className={`text-center font-black ${text} ${
                active ? 'text-ink' : 'text-muted'
              }`}
              maxFontSizeMultiplier={1.2}
              numberOfLines={1}
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
