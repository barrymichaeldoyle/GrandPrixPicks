import { formatPracticeLap } from '@grandprixpicks/shared/practice';
import { preSeasonTestingSentences } from '@grandprixpicks/shared/preSeasonTesting';
import { useState } from 'react';

import { api } from '../../integrations/convex/api';
import { useQuery } from '../../integrations/convex/query';
import { Text, View } from '../../tw';
import { NightButton } from '../night/NightButton';
import { ReadingTitle } from './ReadingTitle';
import { DriverBadge } from '../ui/DriverBadge';

const TABULAR = { fontVariant: ['tabular-nums' as const] };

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
  if (!testing || raceFinished) {
    return null;
  }
  return (
    <View className="gap-3">
      <ReadingTitle>Pre-season testing</ReadingTitle>
      <Text className="text-foreground text-[17px] leading-[26px]">
        {preSeasonTestingSentences(testing).join(' ')}
      </Text>
      <NightButton
        icon={open ? 'chevron-up' : 'chevron-down'}
        label={open ? 'Hide' : 'Every driver’s best lap'}
        onPress={() => setOpen((value) => !value)}
        size="sm"
        tone="dark"
      />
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
                number={driver.driverNumber}
                size="md"
                team={driver.team}
              />
              <Text
                className="text-foreground flex-1 text-right text-[16px] font-bold"
                style={TABULAR}
              >
                {formatPracticeLap(driver.bestLapSeconds ?? undefined)}
              </Text>
              <Text
                className="text-muted w-20 text-right text-[14px]"
                style={TABULAR}
              >
                {driver.laps} laps
              </Text>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}
