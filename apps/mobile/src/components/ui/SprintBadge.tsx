import { Text, View } from '../../tw';
import { colors } from '../../theme/tokens';
import { Ionicons } from './Ionicons';

export function SprintBadge() {
  return (
    <View className="flex-row items-center gap-1 rounded-sm border-[3px] border-ink bg-sprint-text px-1.5 py-0.5">
      <Ionicons name="flash" size={12} color={colors.ink} />
      <Text className="text-[13px] font-black text-ink">Sprint</Text>
    </View>
  );
}
