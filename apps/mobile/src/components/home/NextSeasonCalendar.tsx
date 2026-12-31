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
import { Pressable, Text, View } from '../../tw';
import {
  nightPanel,
  nightPanelRow,
  nightPanelRowDivider,
} from '../night/classes';
import { NightButton } from '../night/NightButton';
import { NightTitle } from '../ui/Night';
import { SprintBadge } from '../ui/SprintBadge';
import { FlagImage } from '../ui/FlagImage';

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
    <View className="gap-2">
      <NightTitle compact>{current.season} calendar</NightTitle>
      <View className={nightPanel}>
        {rounds.map((race, index) => {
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
              className={`${nightPanelRow} active:bg-row-hover ${index > 0 ? nightPanelRowDivider : ''}`}
              key={race.slug}
              onPress={() =>
                navigation.navigate('RaceDetail', { raceSlug: race.slug })
              }
            >
              <FlagImage raceSlug={race.slug} />
              <Text
                adjustsFontSizeToFit
                className="text-foreground min-w-0 flex-1 text-[17px] font-black"
                minimumFontScale={0.8}
                numberOfLines={1}
              >
                {name}
              </Text>
              {race.hasSprint ? <SprintBadge /> : null}
              <Text className="text-foreground text-right text-[16px] font-bold">
                {date}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <NightButton
        label="Full calendar"
        onPress={() => rootNav.navigate('MoreTab', { screen: 'Races' })}
        tone="dark"
      />
    </View>
  );
}
