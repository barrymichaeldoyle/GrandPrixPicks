import { BroadcastField, BroadcastTitle } from '../ui/Broadcast';
import { useUserDateFormat } from '../../lib/dates';
import { FlagImage } from '../ui/FlagImage';
import type { RaceWeekend } from '../../types';

import { Text, View } from '../../tw';

type RaceDetailHeroProps = {
  race: RaceWeekend;
  /** Optional explicit round number to display in the eyebrow. */
  round?: number;
};

export function RaceDetailHero({ race, round }: RaceDetailHeroProps) {
  const { formatLongDate } = useUserDateFormat();
  return (
    <View className="gap-2 overflow-hidden px-4 py-5">
      <BroadcastField />
      <View className="flex-row items-center gap-2">
        <FlagImage raceSlug={race.slug} />
        <Text className="text-xs font-bold text-white uppercase">
          {round != null ? `Round ${round}` : race.country}
          {race.hasSprint ? '  ·  Sprint' : ''}
        </Text>
      </View>
      <BroadcastTitle>{race.name}</BroadcastTitle>
      <Text className="text-sm text-white">
        {formatLongDate(race.weekendStart)}
      </Text>
    </View>
  );
}
