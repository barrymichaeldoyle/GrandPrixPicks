import type { NavigationProp } from '@react-navigation/native';
import { useNavigation } from '@react-navigation/native';
import { resolveDisplayName } from '@grandprixpicks/shared/displayName';
import { SESSION_LABELS } from '@grandprixpicks/shared/sessions';
import { promotedRaceRecap } from '@grandprixpicks/shared/raceRecap';
import { useIsBefore } from '../../lib/useNow';
import { api } from '../../integrations/convex/api';
import { useQuery } from '../../integrations/convex/query';
import { useMobileConfig } from '../../providers/mobile-config';
import { colors } from '../../theme/tokens';
import { Pressable, Text, View } from '../../tw';
import { nightPanel } from '../night/classes';
import { TopFivePicksBar } from '../picks/TopFivePicksBar';
import { Ionicons } from '../ui/Ionicons';
import { NightTitle } from '../ui/Night';
import { Avatar } from '../ui/Avatar';
import { FlagImage } from '../ui/FlagImage';
import { Numeral } from '../ui/Numeral';

/** Both stacks this card can appear in expose a race detail screen. */
type RecapNavigation = NavigationProp<{
  RaceDetail: { raceSlug: string };
}>;

/**
 * The Grand Prix that just ran, above the picker for the next one.
 *
 * The same eight-hour window the web dashboard uses, and the same decision
 * function behind it (`promotedRaceRecap`), so the two apps cannot disagree
 * about whether a weekend is still the thing to show. The backend query carries
 * the window's end; the boundary is read here, because a Convex query re-runs
 * on data change and never because time passed.
 *
 * Renders nothing outside the window, which is most of the calendar.
 */
export function RaceRecapCard({
  /** Spacing below the card, which differs per screen. Applied to the card
   *  itself so nothing is reserved on the screens where it renders nothing. */
  className = '',
}: {
  className?: string;
} = {}) {
  const { convexEnabled } = useMobileConfig();
  const recap = useQuery(api.home.getRaceRecap, convexEnabled ? {} : 'skip');
  const weekend = useQuery(
    api.races.getCurrentWeekend,
    convexEnabled ? {} : 'skip',
  );
  const navigation = useNavigation<RecapNavigation>();
  const withinWindow = useIsBefore(recap?.windowEndsAt);

  const promoted = promotedRaceRecap(
    recap,
    weekend?.race._id,
    // A weekend query that has not answered yet is not proof the picker below
    // is showing a different race, so hold the card until it has.
    withinWindow && weekend !== undefined,
  );
  const viewer = promoted?.viewer ?? null;
  const race = promoted?.race;
  const scores = useQuery(
    api.results.getMyScoresForRace,
    race && viewer ? { raceId: race.id } : 'skip',
  );
  const drivers = useQuery(
    api.drivers.listDrivers,
    race && viewer
      ? {
          round: race.round,
          season: new Date(race.raceStartAt).getUTCFullYear(),
          includeNotRacing: true,
        }
      : 'skip',
  );
  if (!promoted) {
    return null;
  }

  /*
   * One binding, not a boolean beside a nullable field: TypeScript narrows the
   * property expression rather than the object, so a boolean's guard would not
   * travel to the reads below. Non-null means "a session is running".
   */
  const live = promoted.status === 'live' ? promoted.live : null;
  const breakdown = live ? [] : (scores?.race?.enrichedBreakdown ?? []);

  return (
    <Pressable
      accessibilityRole="button"
      className={`gap-3 p-4 active:bg-row-hover ${nightPanel} ${className}`}
      onPress={() =>
        navigation.navigate('RaceDetail', { raceSlug: promoted.race.slug })
      }
    >
      <View className="flex-row items-center gap-3">
        <View className="min-w-0 flex-1">
          <NightTitle compact numberOfLines={1}>
            {promoted.race.name.replace(/ Grand Prix$/, '')}
          </NightTitle>
        </View>
        <FlagImage raceSlug={promoted.race.slug} />
        <Ionicons color={colors.text} name="chevron-forward" size={18} />
      </View>
      {live ? (
        <Text className="text-foreground text-[15px] font-bold">
          {`${SESSION_LABELS[live.sessionType]} in progress`}
        </Text>
      ) : null}

      {promoted.status === 'pending' ? (
        <Text className="text-foreground text-[16px]">Results pending.</Text>
      ) : viewer ? (
        <>
          <View className="flex-row items-end justify-between gap-3">
            <View className="flex-row items-baseline gap-1.5">
              <Text
                className="text-foreground text-[46px] leading-[52px] font-black"
                maxFontSizeMultiplier={1.1}
              >
                {viewer.points}
              </Text>
              <Text className="text-muted text-[16px] font-bold">
                {viewer.points === 1 ? 'point' : 'points'}
              </Text>
            </View>
            <View className="items-end">
              <Text className="text-foreground text-[20px] leading-[25px] font-black">
                {`P${viewer.rank} of ${viewer.fieldSize}`}
              </Text>
              {viewer.seasonRank == null ? null : (
                <View className="flex-row items-center gap-1.5">
                  <Text className="text-muted text-[15px] font-bold">
                    {`Season P${viewer.seasonRank}`}
                  </Text>
                  <SeasonMove delta={viewer.seasonRankDelta} />
                </View>
              )}
            </View>
          </View>
          {breakdown.length > 0 && drivers ? (
            <TopFivePicksBar
              drivers={drivers}
              picks={breakdown.map((pick) => String(pick.driverId))}
              pointsByDriver={
                new Map(
                  breakdown.map((pick) => [String(pick.driverId), pick.points]),
                )
              }
            />
          ) : null}
        </>
      ) : (
        <Text className="text-foreground text-[16px]">
          You had no picks for this race.
        </Text>
      )}

      {/* Said once, under the numbers it qualifies, in the same words the web
          card and the race page's live board use. */}
      {live ? (
        <Text className="text-muted text-[14px] leading-[18px]">
          The running order is live and can change, including after the flag.
        </Text>
      ) : null}

      {promoted.friends.length > 1 ? (
        <View className="border-t-[3px] border-ink pt-2">
          {promoted.friends.map((player) => (
            <View
              className="min-h-[36px] flex-row items-center gap-2.5"
              key={player.userId}
            >
              <Text className="text-foreground w-10 text-[16px] font-black">
                {`P${player.rank}`}
              </Text>
              <Avatar
                imageUrl={player.avatarUrl}
                name={resolveDisplayName(player)}
                size="sm"
              />
              <Text
                className={`flex-1 text-[16px] ${
                  player.isViewer ? 'font-black text-accent' : 'text-foreground'
                }`}
                numberOfLines={1}
              >
                {resolveDisplayName(player)}
              </Text>
              <Text className="text-foreground text-[16px] font-black">
                {player.points}
              </Text>
            </View>
          ))}
        </View>
      ) : null}
    </Pressable>
  );
}

/**
 * Season position change. `null` is a player with no previous standing to
 * compare against, which is not the same statement as "did not move".
 */
function SeasonMove({ delta }: { delta: number | null }) {
  if (delta === null) {
    return <Text className="text-muted text-[15px] font-bold">New</Text>;
  }
  if (delta === 0) {
    return <Text className="text-muted text-[15px]">=</Text>;
  }

  const up = delta > 0;
  return (
    <Numeral tone={up ? 'gain' : 'loss'} variant="small">
      {`${up ? '▲' : '▼'} ${Math.abs(delta)}`}
    </Numeral>
  );
}
