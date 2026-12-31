import { READABLE_COLUMN } from '../lib/layout';
import type { NavigationProp } from '@react-navigation/native';
import { useNavigation } from '@react-navigation/native';
import { useRef } from 'react';
import { FlatList as NativeFlatList } from 'react-native';

import { getCircuitForRace } from '@grandprixpicks/shared/circuits';
import { nightRow, nightRowNext } from '../components/night/classes';
import { placeName, weekendDates } from '../lib/raceNames';
import { SprintBadge } from '../components/ui/SprintBadge';
import { FlagImage } from '../components/ui/FlagImage';
import { Ionicons } from '../components/ui/Ionicons';
import { LoadingScreen } from '../components/ui/LoadingScreen';
import { useUserDateFormat } from '../lib/dates';
import { useNow } from '../lib/useNow';
import { useRaceWeekends } from '../lib/useRaceWeekends';
import type { MoreStackParamList } from '../navigation/types';
import { colors } from '../theme/tokens';
import type { RaceWeekend } from '../types';
import { Pressable, Text, View } from '../tw';

/**
 * The season calendar, mirroring web's `/races`. Every row opens the race
 * detail screen, which carries the session times and published results.
 */
export function RacesScreen() {
  const navigation = useNavigation<NavigationProp<MoreStackParamList>>();
  const { races, isLoading } = useRaceWeekends();
  const { formatShortDate } = useUserDateFormat();
  const now = useNow(60_000);
  const listRef = useRef<NativeFlatList<RaceWeekend>>(null);
  const scrolledRef = useRef(false);

  if (isLoading) {
    return <LoadingScreen />;
  }

  // The next race is the first whose main race has not started yet.
  const nextIndex = races.findIndex(
    (race) => new Date(race.weekendStart).getTime() > now,
  );
  const nextSlug = races[nextIndex]?.slug;

  return (
    <NativeFlatList
      contentContainerStyle={{
        ...READABLE_COLUMN,
        paddingBottom: 32,
        paddingHorizontal: 16,
        paddingTop: 8,
      }}
      data={races}
      // Open on the next race. Every row is rendered up front (a season is
      // two dozen rows) so the index can be scrolled to without measuring.
      initialNumToRender={races.length}
      onContentSizeChange={() => {
        if (nextIndex > 0 && !scrolledRef.current) {
          scrolledRef.current = true;
          listRef.current?.scrollToIndex({
            animated: false,
            index: nextIndex,
            viewPosition: 0.3,
          });
        }
      }}
      // Rows are measured after the first scroll attempt: jump close by the
      // average height, then retry once they exist.
      onScrollToIndexFailed={(info) => {
        listRef.current?.scrollToOffset({
          animated: false,
          offset: info.averageItemLength * info.index,
        });
        setTimeout(() => {
          listRef.current?.scrollToIndex({
            animated: false,
            index: info.index,
            viewPosition: 0.3,
          });
        }, 50);
      }}
      ref={listRef}
      style={{ flex: 1 }}
      keyExtractor={(race) => race.slug}
      renderItem={({ item: race }) => {
        const isNext = race.slug === nextSlug;
        const isPast = new Date(race.weekendStart).getTime() <= now;
        return (
          <Pressable
            accessibilityLabel={`Round ${race.round}, ${race.name}, ${formatShortDate(race.weekendStart)}${race.hasSprint ? ', sprint weekend' : ''}${isNext ? ', next race' : ''}`}
            accessibilityRole="button"
            className={
              isNext
                ? `${nightRowNext} active:opacity-80`
                : `${nightRow} active:opacity-80`
            }
            onPress={() =>
              navigation.navigate('RaceDetail', { raceSlug: race.slug })
            }
            style={{ marginBottom: 8, minHeight: 64 }}
          >
            <FlagImage raceSlug={race.slug} />
            <View className="min-w-0 flex-1 pl-0.5">
              <Text
                className={`text-[19px] leading-[23px] font-black ${
                  isNext
                    ? 'text-ink'
                    : isPast
                      ? 'text-muted'
                      : 'text-foreground'
                }`}
                numberOfLines={2}
              >
                {placeName(race.name)}
              </Text>
              <Text
                className={`text-[15px] leading-[19px] font-bold ${isNext ? 'text-ink' : 'text-muted'}`}
              >
                {weekendDates(
                  race.weekendStart,
                  getCircuitForRace(race.slug)?.timeZone,
                )}
              </Text>
            </View>
            {race.hasSprint ? <SprintBadge /> : null}
            <Ionicons
              color={isNext ? colors.ink : colors.textMuted}
              name="chevron-forward"
              size={18}
            />
          </Pressable>
        );
      }}
    />
  );
}
