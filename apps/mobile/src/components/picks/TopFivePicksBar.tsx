import { getTeamColor } from '../../lib/teamColors';
import { Pressable, Text, View } from '../../tw';

type Driver = {
  _id: string;
  code: string;
  /** What VoiceOver reads: a code like "NOR" is spoken as a word. */
  displayName?: string | null;
  team?: string | null;
};

export function TopFivePicksBar({
  picks,
  drivers,
  onEdit,
}: {
  picks: ReadonlyArray<string>;
  drivers: ReadonlyArray<Driver>;
  onEdit?: () => void;
}) {
  const byId = new Map(drivers.map((driver) => [driver._id, driver]));
  const picked = picks
    .map((id) => byId.get(id))
    .filter((driver): driver is Driver => driver != null);

  if (picked.length === 0) {
    return null;
  }

  return (
    <View className="mt-2 flex-row gap-1">
      {picked.map((driver, index) => {
        const cell = (
          <>
            <View className="flex-row items-center gap-1">
              <View
                className="h-1.5 w-1.5 rounded-full"
                style={{ backgroundColor: getTeamColor(driver.team) }}
              />
              <Text className="text-xs text-broadcast-muted">{`P${index + 1}`}</Text>
            </View>
            <Text className="text-sm font-bold text-white" numberOfLines={1}>
              {driver.code}
            </Text>
          </>
        );
        const className =
          'min-h-12 min-w-0 flex-1 items-center justify-center rounded-sm bg-broadcast-hover py-1';
        if (!onEdit) {
          return (
            <View className={className} key={driver._id}>
              {cell}
            </View>
          );
        }

        return (
          <Pressable
            accessibilityLabel={`Edit your Top 5. P${index + 1}, ${driver.displayName ?? driver.code}`}
            accessibilityRole="button"
            className={className}
            key={driver._id}
            onPress={onEdit}
          >
            {cell}
          </Pressable>
        );
      })}
    </View>
  );
}
