import { placeName } from '../../lib/raceNames';
import type { NavigationProp } from '@react-navigation/native';
import { useNavigation } from '@react-navigation/native';
import type { FunctionReturnType } from 'convex/server';
import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import { ANONYMOUS_NAME } from '@grandprixpicks/shared/displayName';
import { seasonRecapPath } from '@grandprixpicks/shared/seasonRecap';

import { api } from '../../integrations/convex/api';
import { useQuery } from '../../integrations/convex/query';
import {
  championsLabel,
  offSeasonTitle,
  seasonRankLabel,
} from '../../lib/offSeason';
import { siteUrl } from '../../lib/siteUrl';
import { useIsSignedIn } from '../../lib/useIsSignedIn';
import { useLayoutClass } from '../../lib/useLayoutClass';
import type {
  HomeStackParamList,
  RootTabParamList,
} from '../../navigation/types';
import { useMobileConfig } from '../../providers/mobile-config';
import { NoUpcomingRaceCard } from '../../screens/picks/PicksStates';
import { Pressable, Text, View } from '../../tw';
import { PlayerCar } from '../night/Car';
import {
  nightPanel,
  nightPanelRow,
  nightPanelRowDivider,
  nightTrack,
} from '../night/classes';
import { NightButton } from '../night/NightButton';
import { NightTitle } from '../ui/Night';
import { StandingRow } from '../StandingRow';
import { boardFloor, finalStandings } from '../../lib/standings';
import { FlagImage } from '../ui/FlagImage';
import { NextSeasonCalendar } from './NextSeasonCalendar';
import { SeasonPicksCard } from './SeasonPicksCard';
import { StartLights, startLightsDue } from './StartLights';

type OffSeasonRecap = NonNullable<
  FunctionReturnType<typeof api.seasonRecap.getMyOffSeasonRecap>
>;

/** Where the player finished that weekend, or its points when unranked. */
function bestWeekendFigure(weekend: {
  points: number;
  rank: number | null;
  players: number;
}): string {
  return weekend.rank !== null
    ? `P${weekend.rank} of ${weekend.players}`
    : `${weekend.points} pts`;
}

/**
 * Home with no race to pick: the finished season when the backend says the
 * last one is complete (`seasonRecap.getMyOffSeasonRecap`, see
 * `docs/season-rollover.md`), otherwise `NoUpcomingRaceCard`.
 *
 * In two columns a guest has no feed to fill the second one, so what follows
 * the gantry goes there instead: `NoRaceHome` draws the gantry and
 * `GuestSeason` the rest.
 *
 * Before the next season's round 1, the start gantry (`StartLights`) leads,
 * for guests too, and the finished season's card follows for a signed-in
 * player. Otherwise the query is signed-in only (it answers null for a
 * guest), so a guest gets `NoUpcomingRaceCard`. Nothing renders while a signed-in answer loads, so
 * the no-race card does not flash before the season card replaces it.
 */
export function NoRaceHome() {
  const twoColumns = useLayoutClass() === 'expanded';
  const { convexEnabled } = useMobileConfig();
  const isSignedIn = useIsSignedIn();
  const offSeason = useQuery(
    api.seasonRecap.getMyOffSeasonRecap,
    convexEnabled && isSignedIn ? {} : 'skip',
  );
  // Read once per mount, like the gantry's own clock.
  const [gantry] = useState(() => startLightsDue(Date.now()));
  if (isSignedIn && offSeason === undefined) {
    return null;
  }
  if (gantry) {
    return (
      <>
        <StartLights
          seasonPicks={
            isSignedIn ? (
              <SeasonPicksCard inHero slot="lead" weekendRace={null} />
            ) : null
          }
          signedIn={isSignedIn}
        />
        {isSignedIn ? (
          <>
            {offSeason ? <OffSeasonCard offSeason={offSeason} /> : null}
            <NextSeasonCalendar />
          </>
        ) : twoColumns ? null : (
          <GuestSeason />
        )}
      </>
    );
  }
  return offSeason ? (
    <>
      <SeasonPicksCard slot="lead" weekendRace={null} />
      <OffSeasonCard offSeason={offSeason} />
      <NextSeasonCalendar />
    </>
  ) : (
    <>
      <SeasonPicksCard slot="lead" weekendRace={null} />
      <NoUpcomingRaceCard />
    </>
  );
}

/** What a guest reads between seasons: how the last one ended, what is next. */
export function GuestSeason() {
  const { convexEnabled } = useMobileConfig();
  return (
    <>
      {convexEnabled ? <GuestPodium /> : null}
      <NextSeasonCalendar />
    </>
  );
}

/**
 * The season just finished, in the weekend card's place on Home: web's
 * `DashboardSeasonCard`, with its labels. Every figure is from the season
 * board (Top 5 plus H2H): the champion is its P1, the viewer's rank and
 * points are their row on it. The champion is named only to a viewer with
 * no season of their own. The recap page opens in the in-app browser, as
 * the season-recap bell row does. No share buttons: social sharing is outside
 * the mobile MVP (`docs/mobile-mvp.md`).
 */
function OffSeasonCard({ offSeason }: { offSeason: OffSeasonRecap }) {
  const navigation = useNavigation<NavigationProp<HomeStackParamList>>();
  const rootNav = useNavigation<NavigationProp<RootTabParamList>>();
  const { season, champions, viewer } = offSeason;
  const username = viewer?.username ?? null;
  const bestWeekend = viewer?.bestWeekend ?? null;

  return (
    <View className="gap-2">
      <NightTitle compact>{offSeasonTitle(season, viewer !== null)}</NightTitle>
      <View className={nightPanel}>
        {/* The champion stands in for a season of the viewer's own: a player
            who scored gets their own figures instead. */}
        {viewer === null
          ? champions.map((champion) => {
              const name = champion.username ?? ANONYMOUS_NAME;
              const championUsername = champion.username;
              return (
                <Pressable
                  accessibilityLabel={`${championsLabel(1)}: ${name}${championUsername ? ', view profile' : ''}`}
                  accessibilityRole={championUsername ? 'link' : undefined}
                  className="items-center gap-1 p-4 active:bg-row-hover"
                  // No profile to open without a username.
                  disabled={!championUsername}
                  key={champion.userId}
                  onPress={() => {
                    if (championUsername) {
                      navigation.navigate('PublicProfile', {
                        username: championUsername,
                      });
                    }
                  }}
                >
                  <PlayerCar mood="happy" player={champion} size={170} />
                  <Text
                    className="text-foreground text-[22px] leading-[27px] font-black"
                    numberOfLines={1}
                  >
                    {name}
                  </Text>
                  <Text className="text-muted text-[15px] font-bold">
                    {championsLabel(1)}
                  </Text>
                </Pressable>
              );
            })
          : null}
        {viewer ? (
          <>
            <View className="flex-row">
              {viewer.rank === null ? null : (
                <Figure
                  label={`of ${viewer.players}`}
                  spoken={seasonRankLabel(viewer.rank, viewer.players)}
                  value={`P${viewer.rank}`}
                />
              )}
              <Figure
                label={viewer.points === 1 ? 'point' : 'points'}
                value={String(viewer.points)}
              />
            </View>
            {bestWeekend ? (
              <Pressable
                accessibilityLabel={`Best weekend: ${bestWeekend.raceName}, ${bestWeekendFigure(bestWeekend)}`}
                accessibilityRole="link"
                className={`${nightPanelRow} ${nightPanelRowDivider} active:bg-row-hover`}
                onPress={() =>
                  navigation.navigate('RaceDetail', {
                    raceSlug: bestWeekend.raceSlug,
                  })
                }
              >
                <FlagImage raceSlug={bestWeekend.raceSlug} />
                <View className="min-w-0 flex-1">
                  <Text
                    className="text-foreground text-[17px] leading-[21px] font-black"
                    numberOfLines={1}
                  >
                    {placeName(bestWeekend.raceName)}
                  </Text>
                  <Text className="text-muted text-[14px] leading-[18px]">
                    Best weekend
                  </Text>
                </View>
                <Text className="text-foreground text-[17px] font-black">
                  {bestWeekendFigure(bestWeekend)}
                </Text>
              </Pressable>
            ) : null}
          </>
        ) : null}
      </View>

      {viewer && username ? (
        <NightButton
          label="Your season recap"
          onPress={() => {
            void WebBrowser.openBrowserAsync(
              siteUrl(seasonRecapPath(username, season)),
            );
          }}
          tone="dark"
        />
      ) : (
        <NightButton
          label="Full standings"
          onPress={() =>
            rootNav.navigate('LeaderboardTab', {
              screen: 'LeaderboardMain',
              params: { time: 'season' },
            })
          }
          tone="dark"
        />
      )}
    </View>
  );
}

/** A big figure with one word under it. */
function Figure({
  value,
  label,
  spoken = `${value} ${label}`,
}: {
  value: string;
  label: string;
  spoken?: string;
}) {
  return (
    <View
      accessibilityLabel={spoken}
      accessible
      className="flex-1 items-center py-4"
    >
      <Text
        adjustsFontSizeToFit
        className="text-foreground text-[44px] leading-[50px] font-black"
        maxFontSizeMultiplier={1.1}
        numberOfLines={1}
      >
        {value}
      </Text>
      <Text className="text-muted text-[16px] font-bold">{label}</Text>
    </View>
  );
}

// Share the six-player subscription already held by FeedScreen.
function GuestPodium() {
  const navigation = useNavigation<NavigationProp<HomeStackParamList>>();
  const tabs = useNavigation<NavigationProp<RootTabParamList>>();
  const board = useQuery(api.leaderboards.getCombinedSeasonLeaderboard, {
    limit: 6,
  });
  const calendar = useQuery(api.races.listCurrentSeason, {});
  if (!board?.entries.length || !finalStandings(board.season, calendar)) {
    return null;
  }
  return (
    <View className="gap-2">
      <NightTitle compact>{board.season} final standings</NightTitle>
      <View className={nightTrack}>
        {board.entries.slice(0, 3).map((entry, index) => (
          <StandingRow
            entry={entry}
            final
            from={boardFloor(board.entries)}
            key={entry.userId}
            last={index === 2}
            leaderPoints={board.entries[0]?.points}
            onPress={(username) =>
              navigation.navigate('PublicProfile', { username })
            }
          />
        ))}
      </View>
      <NightButton
        label="Full standings"
        onPress={() =>
          tabs.navigate('LeaderboardTab', {
            screen: 'LeaderboardMain',
            params: { time: 'season' },
          })
        }
        tone="dark"
      />
    </View>
  );
}
