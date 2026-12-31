import { colors } from '../../theme/tokens';
import { ActivityIndicator, View } from '../../tw';

/** No fill of its own: it waits on whatever night the screen already has. */
export function LoadingScreen() {
  return (
    <View className="flex-1 items-center justify-center">
      <ActivityIndicator color={colors.accent} size="large" />
    </View>
  );
}
