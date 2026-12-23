import type { NavigationProp } from '@react-navigation/native';
import { useNavigation } from '@react-navigation/native';
import { safeFormatDate } from '@grandprixpicks/shared/dates';
import { getRaceTimeZoneFromSlug } from '@grandprixpicks/shared/raceTimezones';

import { api } from '../../integrations/convex/api';
import { useQuery } from '../../integrations/convex/query';
import { useUserDateFormat } from '../../lib/dates';
import { mapConvexRaceToWeekend } from '../../lib/races';
import type {
  HomeStackParamList,
  RootTabParamList,
} from '../../navigation/types';
import { useMobileConfig } from '../../providers/mobile-config';
import { colors } from '../../theme/tokens';
import { Pressable, Text, View } from '../../tw';
import { FlagImage } from '../ui/FlagImage';
import { Ionicons } from '../ui/Ionicons';

/** Enough to answer "when does it start, and what comes next". */
const ROUNDS_SHOWN = 5;

/**
 * The opening rounds of next season, under the finished season's card on an
 * off-season Home: web's `NextSeasonCalendarCard`. `listCurrentSeason` is the
 * season of the next round to lock, so once next year is seeded its rounds
 * are next year's. Race day is printed in the circuit's own time zone, as F1
 * bills it (Las Vegas races on a Saturday night).
 */
export function NextSeasonCalendar() {
  const { convexEnabled } = useMobileConfig();
  const navigation = useNavigation<NavigationProp<HomeStackParamList>>();
  const rootNav = useNavigation<NavigationProp<RootTabParamList>>();
  const current = useQuery(
    api.races.listCurrentSeason,
    convexEnabled ? {} : 'skip',
  );

  // The player's own date order, as the Races list has it.
  const { settings } = useUserDateFormat();

  const now = Date.now();
  const rounds = (current?.races ?? [])
    .map((race) => mapConvexRaceToWeekend(race))
    .filter((race): race is NonNullable<typeof race> => race !== null)
    .filter((race) => new Date(race.weekendStart).getTime() > now)
    .slice(0, ROUNDS_SHOWN);
  if (current === undefined || rounds.length === 0) {
    return null;
  }

  return (
    <View className="border-b border-broadcast-base bg-broadcast-row">
      <View className="px-4 pt-4 pb-1">
        <Text accessibilityRole="header" className="text-muted text-xs">
          {current.season} calendar
        </Text>
      </View>
      {rounds.map((race) => {
        const name = race.name.replace(/ Grand Prix$/, ' GP');
        const date = safeFormatDate(
          new Date(race.weekendStart),
          settings.locale,
          {
            day: 'numeric',
            month: 'short',
            timeZone: getRaceTimeZoneFromSlug(race.slug) ?? 'UTC',
          },
        );
        return (
          <Pressable
            accessibilityLabel={`${name}${race.hasSprint ? ', sprint weekend' : ''}, ${date}`}
            accessibilityRole="link"
            className="min-h-11 flex-row items-center gap-3 border-t border-border px-4 py-2 active:bg-broadcast-hover"
            key={race.slug}
            onPress={() =>
              navigation.navigate('RaceDetail', { raceSlug: race.slug })
            }
          >
            <FlagImage raceSlug={race.slug} />
            <Text
              className="text-foreground min-w-0 flex-1 text-sm"
              numberOfLines={1}
            >
              {name}
            </Text>
            {race.hasSprint ? (
              <Text className="text-xs text-sprint-text">Sprint</Text>
            ) : null}
            <Text className="text-muted w-14 text-right text-xs">{date}</Text>
          </Pressable>
        );
      })}
      <Pressable
        accessibilityRole="link"
        className="min-h-11 flex-row items-center gap-1 border-t border-border px-4 py-3 active:bg-broadcast-hover"
        onPress={() => rootNav.navigate('MoreTab', { screen: 'Races' })}
      >
        <Text className="text-xs font-semibold text-accent">Full calendar</Text>
        <Ionicons color={colors.accent} name="arrow-forward" size={12} />
      </Pressable>
    </View>
  );
}
