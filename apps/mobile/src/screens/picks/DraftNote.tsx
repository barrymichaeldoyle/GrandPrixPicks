import { Pressable, Text, View } from '../../tw';

export const DRAFT_NOTE_HEIGHT = 44;

/** Over an editor holding picks from this device that were never saved. */
export function DraftNote({
  label,
  onDiscard,
}: {
  label: string;
  onDiscard: () => void;
}) {
  return (
    <View
      className="flex-row items-center justify-center gap-3"
      style={{ minHeight: DRAFT_NOTE_HEIGHT }}
    >
      <Text
        className="text-foreground shrink text-[14px]"
        adjustsFontSizeToFit
        numberOfLines={1}
      >
        {label}
      </Text>
      <Pressable
        accessibilityRole="button"
        className="min-h-[44px] justify-center"
        hitSlop={8}
        onPress={onDiscard}
      >
        <Text className="text-[14px] font-black text-accent">Discard</Text>
      </Pressable>
    </View>
  );
}
