import { Ionicons } from '../ui/Ionicons';

import { displayTeamName, getTeamColor } from '../../lib/teamColors';
import { colors } from '../../theme/tokens';
import { Pressable, Text, View } from '../../tw';

import { NationalityFlag } from '../ui/FlagImage';
import type { H2HDuelDriver, H2HDuelMatchup } from './H2HDuelQuestion';

type H2HMatchupGridProps = {
  matchups: ReadonlyArray<H2HDuelMatchup>;
  selections: Record<string, string>;
  mode: 'interactive' | 'readonly';
  onSelect?: (matchupId: string, driverId: string) => void;
};

/**
 * Every battle at once, for someone editing a saved card, where scanning beats
 * stepping. The team colour belongs to the pair, the check to the pick.
 */
export function H2HMatchupGrid({
  matchups,
  selections,
  mode,
  onSelect,
}: H2HMatchupGridProps) {
  if (matchups.length === 0) {
    return (
      <View className="py-2">
        <Text className="text-muted text-[13px]">
          No team-mate battles this season.
        </Text>
      </View>
    );
  }

  return (
    <View className="gap-2">
      {matchups.map((matchup) => {
        const selected = selections[matchup._id];

        return (
          <View className="gap-1.5" key={matchup._id}>
            <View className="flex-row items-center gap-1.5 pt-1">
              <View
                className="h-[5px] w-[5px] rounded-full"
                style={{ backgroundColor: getTeamColor(matchup.team) }}
              />
              <Text className="text-xs font-medium text-broadcast-muted">
                {displayTeamName(matchup.team)}
              </Text>
            </View>
            <View className="flex-row gap-1.5">
              {[matchup.driver1, matchup.driver2].map((driver) => (
                <DriverCell
                  driver={driver}
                  isSelected={selected === driver._id}
                  key={driver._id}
                  mode={mode}
                  onPress={() => onSelect?.(matchup._id, driver._id)}
                  teamLabel={displayTeamName(matchup.team)}
                />
              ))}
            </View>
          </View>
        );
      })}
    </View>
  );
}

function DriverCell({
  driver,
  teamLabel,
  isSelected,
  mode,
  onPress,
}: {
  driver: H2HDuelDriver;
  teamLabel: string;
  isSelected: boolean;
  mode: 'interactive' | 'readonly';
  onPress: () => void;
}) {
  const isInteractive = mode === 'interactive';
  const surname = (driver.displayName ?? driver.code).split(' ').pop();

  return (
    <Pressable
      accessibilityLabel={`${teamLabel}, ${driver.displayName ?? driver.code}`}
      accessibilityRole={isInteractive ? 'button' : 'text'}
      accessibilityState={{ selected: isSelected }}
      className={`min-h-14 flex-1 flex-row items-center gap-1 rounded-sm border px-2.5 py-2 ${isSelected ? 'border-accent bg-broadcast-hover' : 'border-transparent bg-broadcast-row'}`}
      disabled={!isInteractive}
      onPress={onPress}
    >
      <View className="min-w-0 flex-1 gap-1">
        <Text className="text-sm font-semibold text-white" numberOfLines={2}>
          {surname}
        </Text>
        <View className="flex-row items-center gap-1.5">
          {driver.nationality ? (
            <NationalityFlag code={driver.nationality} />
          ) : null}
          <Text className="text-xs text-broadcast-muted">
            {driver.code}
            {driver.number != null ? ` · #${driver.number}` : ''}
          </Text>
        </View>
      </View>
      {isSelected || isInteractive ? (
        <Ionicons
          name={isSelected ? 'checkmark-circle' : 'ellipse-outline'}
          color={isSelected ? colors.accent : colors.textMuted}
          size={18}
        />
      ) : null}
    </Pressable>
  );
}
