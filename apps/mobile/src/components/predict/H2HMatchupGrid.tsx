import { Pressable as RNPressable, View as RNView } from 'react-native';

import { displayTeamName, getTeamFill } from '../../lib/teamColors';
import { colors } from '../../theme/tokens';
import { Text, View } from '../../tw';
import { FADES_AS_ONE } from '../night/fade';
import { DriverHelmet } from '../night/Helmet';
import { Slab } from '../night/Slab';
import { NationalityFlag } from '../ui/FlagImage';
import type { H2HDuelDriver, H2HDuelMatchup } from './H2HDuelQuestion';

type H2HMatchupGridProps = {
  matchups: ReadonlyArray<H2HDuelMatchup>;
  selections: Record<string, string>;
  mode: 'interactive' | 'readonly';
  onSelect?: (matchupId: string, driverId: string) => void;
};

/**
 * Every battle at once, for someone editing a saved card or picking a season,
 * where scanning beats stepping. The same two cards as a duel, small: the one
 * you called smiles, the other fades.
 */
export function H2HMatchupGrid({
  matchups,
  selections,
  mode,
  onSelect,
}: H2HMatchupGridProps) {
  if (matchups.length === 0) {
    return (
      <Text className="text-foreground py-4 text-center text-[16px]">
        No team-mate battles this season.
      </Text>
    );
  }

  return (
    <View className="gap-2">
      {matchups.map((matchup) => {
        const selected = selections[matchup._id];
        return (
          <RNView key={matchup._id} style={{ flexDirection: 'row', gap: 8 }}>
            {[matchup.driver1, matchup.driver2].map((driver) => (
              <DriverCell
                driver={driver}
                interactive={mode === 'interactive'}
                key={driver._id}
                lost={selected !== undefined && selected !== driver._id}
                onPress={() => onSelect?.(matchup._id, driver._id)}
                team={matchup.team}
                won={selected === driver._id}
              />
            ))}
            <RNView
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              pointerEvents="none"
              style={{
                alignItems: 'center',
                bottom: 0,
                justifyContent: 'center',
                left: 0,
                position: 'absolute',
                right: 0,
                top: 0,
              }}
            >
              <RNView
                style={{
                  alignItems: 'center',
                  backgroundColor: colors.accent,
                  borderColor: colors.ink,
                  borderRadius: 15,
                  borderWidth: 3,
                  height: 30,
                  justifyContent: 'center',
                  width: 30,
                }}
              >
                <Text
                  className="font-black text-ink"
                  maxFontSizeMultiplier={1}
                  style={{ fontSize: 12, lineHeight: 15 }}
                >
                  vs
                </Text>
              </RNView>
            </RNView>
          </RNView>
        );
      })}
    </View>
  );
}

function DriverCell({
  driver,
  team,
  won,
  lost,
  interactive,
  onPress,
}: {
  driver: H2HDuelDriver;
  team: string;
  won: boolean;
  lost: boolean;
  interactive: boolean;
  onPress: () => void;
}) {
  const { fill, ink } = getTeamFill(team);
  return (
    <RNPressable
      {...(lost ? FADES_AS_ONE : null)}
      accessibilityLabel={`${displayTeamName(team)}, ${driver.displayName ?? driver.code}`}
      accessibilityRole={interactive ? 'button' : 'text'}
      accessibilityState={{ selected: won }}
      disabled={!interactive}
      onPress={onPress}
      style={{ flex: 1, opacity: lost ? 0.4 : 1 }}
    >
      {({ pressed }) => (
        <Slab
          color={fill}
          depth={6}
          faceStyle={{
            alignItems: 'center',
            flexDirection: 'row',
            gap: 8,
            justifyContent: 'center',
            paddingHorizontal: 8,
          }}
          pressed={pressed}
          radius={16}
          style={{ minHeight: 62 }}
        >
          <DriverHelmet
            code={driver.code}
            mood={won ? 'happy' : lost ? 'sad' : 'ok'}
            size={42}
            team={team}
          />
          <Text
            className="font-black"
            maxFontSizeMultiplier={1.1}
            numberOfLines={1}
            style={{
              color: ink,
              fontSize: 25,
              letterSpacing: -0.8,
              lineHeight: 29,
            }}
          >
            {driver.code}
          </Text>
          {driver.nationality ? (
            <NationalityFlag code={driver.nationality} width={24} />
          ) : null}
        </Slab>
      )}
    </RNPressable>
  );
}
