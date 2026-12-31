import { getCircuitForRace } from '@grandprixpicks/shared/circuits';

import { placeName, weekendDates } from '../../lib/raceNames';
import type { RaceWeekend } from '../../types';
import { useArtScale } from '../../lib/useLayoutClass';
import { Text, View } from '../../tw';
import type { PodiumDriver } from '../night/Podium';
import { Podium } from '../night/Podium';
import { FlagImage } from '../ui/FlagImage';
import { NightTitle } from '../ui/Night';
import { SprintBadge } from '../ui/SprintBadge';

/**
 * The top of a race page: the place, the host's flag with its dates, and the
 * podium once there is one. The flag stays with the dates: next to a winner it
 * would read as theirs.
 */
export function RaceDetailHero({
  race,
  podium,
}: {
  race: RaceWeekend;
  /** The first three of the race, in order. */
  podium?: readonly PodiumDriver[];
}) {
  const place = placeName(race.name);
  const scale = Math.min(1.35, useArtScale());
  return (
    <View className="gap-1.5">
      <View accessibilityLabel={race.name} accessible>
        <NightTitle size={Math.round((place.length > 11 ? 42 : 54) * scale)}>
          {place}
        </NightTitle>
      </View>
      <View className="flex-row flex-wrap items-center gap-2.5">
        <FlagImage raceSlug={race.slug} />
        <Text className="text-foreground text-[19px] font-bold">
          {weekendDates(
            race.weekendStart,
            getCircuitForRace(race.slug)?.timeZone,
          )}
        </Text>
        {race.hasSprint ? <SprintBadge /> : null}
      </View>
      {podium && podium.length > 0 ? (
        <View className="pt-5">
          <Podium drivers={podium} layout="three" />
        </View>
      ) : null}
    </View>
  );
}
