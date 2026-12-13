import { formatPracticeLap } from '@grandprixpicks/shared/practice';
import { preSeasonTestingSentences } from '@grandprixpicks/shared/preSeasonTesting';
import { useState } from 'react';
import type { TextStyle } from 'react-native';

import { api } from '../../integrations/convex/api';
import { useQuery } from '../../integrations/convex/query';
import { useTypography } from '../../theme/typography';
import { Pressable, Text, View } from '../../tw';
import { DriverBadge } from '../ui/DriverBadge';

/**
 * Pre-season testing on the season opener's screen, matching web's
 * `PreSeasonTesting`: the same sentences, then every driver's best lap and
 * laps behind a toggle. Renders nothing on any other race, before a day has
 * run, and once the opener is finished.
 */
export function PreSeasonTesting({
  raceSlug,
  raceFinished,
}: {
  raceSlug: string;
  raceFinished: boolean;
}) {
  const testing = useQuery(
    api.preSeasonTesting.getForRaceSlug,
    raceFinished ? 'skip' : { raceSlug },
  );
  const [open, setOpen] = useState(false);
  const { numeralFontFamily } = useTypography();
  if (!testing || raceFinished) {
    return null;
  }
  const mono: TextStyle = {
    fontVariant: ['tabular-nums'],
    ...(numeralFontFamily ? { fontFamily: numeralFontFamily } : null),
  };

  return (
    <View className="gap-3">
      <Text
        accessibilityRole="header"
        className="text-foreground text-lg font-bold"
      >
        Pre-season testing
      </Text>
      <Text className="text-muted text-sm leading-6">
        {preSeasonTestingSentences(testing).join(' ')}
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        className="min-h-11 justify-center"
        onPress={() => setOpen((value) => !value)}
      >
        <Text className="text-foreground text-sm font-semibold">
          {open ? 'Hide' : 'Every driver’s best lap'}
        </Text>
      </Pressable>
      {open ? (
        <View>
          {testing.drivers.map((driver) => (
            <View
              key={driver.driverNumber}
              className="flex-row items-center gap-2 py-1.5"
            >
              <DriverBadge
                code={driver.code}
                displayName={driver.displayName}
                fill="sunken"
                number={driver.driverNumber}
                size="md"
                team={driver.team}
              />
              <Text
                className="text-foreground flex-1 text-right text-xs font-semibold"
                style={mono}
              >
                {formatPracticeLap(driver.bestLapSeconds ?? undefined)}
              </Text>
              <Text className="text-muted w-12 text-right text-xs" style={mono}>
                {driver.laps} laps
              </Text>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}
