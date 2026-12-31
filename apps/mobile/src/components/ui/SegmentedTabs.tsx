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
      className="flex-row rounded-xl border-4 border-ink bg-panel-deep p-[3px]"
    >
      {options.map((option) => {
        const isActive = option.value === value;
        return (
          <Pressable
            accessibilityRole="tab"
            accessibilityState={{ selected: isActive }}
            key={option.value}
            onPress={() => onChange(option.value)}
            className={`min-h-[44px] min-w-0 flex-1 items-center justify-center rounded-md px-1 py-1.5 ${
              // Both states carry an `active:` class: adding or removing the
              // pressable state after the first render remounts the tab.
              isActive
                ? 'bg-foreground active:bg-foreground'
                : 'active:bg-panel'
            }`}
          >
            <Text
              className={`text-center text-[16px] leading-[19px] font-black ${
                isActive ? 'text-ink' : 'text-muted'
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
