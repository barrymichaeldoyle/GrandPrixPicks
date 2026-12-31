import { View } from '../../tw';
import { Kerb } from '../night/Kerb';

/**
 * The break between two race weekends in the activity stream, matching web's
 * `WeekendSplit`. No label: the panel underneath flies the flag and names the
 * race.
 */
export function WeekendSplit() {
  return (
    <View className="mx-3 mt-5 mb-3.5">
      <Kerb variant="strip" />
    </View>
  );
}
