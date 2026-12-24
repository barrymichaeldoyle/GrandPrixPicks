import { Text, View } from '../../tw';
import { colors } from '../../theme/tokens';
import { Ionicons } from './Ionicons';

export function SprintBadge() {
  return (
    <View className="flex-row items-center gap-1 rounded-sm bg-sprint-text px-1.5 py-0.5">
      <Ionicons name="flash" size={12} color={colors.broadcastBase} />
      <Text className="text-[11px] font-extrabold text-broadcast-base uppercase">
        Sprint
      </Text>
    </View>
  );
}
