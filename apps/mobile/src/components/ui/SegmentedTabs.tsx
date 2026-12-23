import { Pressable, Text, View } from '../../tw';

type SegmentOption<T extends string> = {
  value: T;
  label: string;
};

type SegmentedTabsProps<T extends string> = {
  value: T;
  options: ReadonlyArray<SegmentOption<T>>;
  onChange: (value: T) => void;
};

export function SegmentedTabs<T extends string>({
  value,
  options,
  onChange,
}: SegmentedTabsProps<T>) {
  return (
    <View
      accessibilityRole="tablist"
      className="flex-row rounded-sm bg-broadcast-base p-1"
    >
      {options.map((option) => {
        const isActive = option.value === value;
        return (
          <Pressable
            accessibilityRole="tab"
            accessibilityState={{ selected: isActive }}
            key={option.value}
            onPress={() => onChange(option.value)}
            className={`min-h-11 flex-1 items-center justify-center rounded-sm py-2 ${
              // Both states carry an `active:` class: adding or removing the
              // pressable state after the first render remounts the tab.
              isActive
                ? 'bg-button-accent active:bg-button-accent'
                : 'active:bg-surface-elevated'
            }`}
          >
            <Text
              className={`text-[13px] font-bold ${
                isActive ? 'text-text-on-accent' : 'text-muted'
              }`}
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
