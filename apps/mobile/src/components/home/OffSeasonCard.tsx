import type { NavigationProp } from '@react-navigation/native';
import { useNavigation } from '@react-navigation/native';
import type { FunctionReturnType } from 'convex/server';
import * as WebBrowser from 'expo-web-browser';
import type { ReactNode } from 'react';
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
import type {
  HomeStackParamList,
  RootTabParamList,
} from '../../navigation/types';
import { useMobileConfig } from '../../providers/mobile-config';
import { NoUpcomingRaceCard } from '../../screens/picks/PicksStates';
import { colors } from '../../theme/tokens';
import { Pressable, Text, View } from '../../tw';
import { BroadcastField, BroadcastTitle } from '../ui/Broadcast';
import { StandingRow } from '../StandingRow';
import { finalStandings } from '../../lib/standings';
import { Avatar } from '../ui/Avatar';
import { FlagImage } from '../ui/FlagImage';
import { Ionicons } from '../ui/Ionicons';
import { NextSeasonCalendar } from './NextSeasonCalendar';
import { Numeral } from '../ui/Numeral';
import { StartLights, startLightsDue } from './StartLights';

type OffSeasonRecap = NonNullable<
  FunctionReturnType<typeof api.seasonRecap.getMyOffSeasonRecap>
>;

/**
 * Home with no race to pick: the finished season when the backend says the
 * last one is complete (`seasonRecap.getMyOffSeasonRecap`, see
 * `docs/season-rollover.md`), otherwise `NoUpcomingRaceCard`.
 *
 * Before the next season's round 1, the start gantry (`StartLights`) leads,
 * for guests too, and the finished season's card follows for a signed-in
 * player. Otherwise the query is signed-in only (it answers null for a
 * guest), so a guest gets `NoUpcomingRaceCard`. Nothing renders while a signed-in answer loads, so
 * the no-race card does not flash before the season card replaces it.
 */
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

export function NoRaceHome() {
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
        <StartLights signedIn={isSignedIn} />
        {offSeason ? (
          <OffSeasonCard offSeason={offSeason} />
        ) : !isSignedIn && convexEnabled ? (
          <GuestPodium />
        ) : null}
        <NextSeasonCalendar />
      </>
    );
  }
  return offSeason ? (
    <>
      <OffSeasonCard offSeason={offSeason} />
      <NextSeasonCalendar />
    </>
  ) : (
    <NoUpcomingRaceCard />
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
    <View className="overflow-hidden border-b border-broadcast-base bg-broadcast-row">
      <View className="px-4 py-4">
        <BroadcastField />
        <BroadcastTitle compact>
          {offSeasonTitle(season, viewer !== null)}
        </BroadcastTitle>
      </View>

      <View>
        {/* The champion stands in for a season of the viewer's own: a player
            who scored gets their own figures instead. */}
        {viewer === null && champions.length > 0 ? (
          <Row label={championsLabel(champions.length)}>
            <View className="flex-row flex-wrap gap-x-4 gap-y-1">
              {champions.map((champion) => {
                const name = champion.username ?? ANONYMOUS_NAME;
                const content = (
                  <>
                    <Avatar
                      imageUrl={champion.avatarUrl}
                      name={name}
                      size="sm"
                    />
                    <Text
                      className="text-foreground shrink text-sm font-semibold"
                      numberOfLines={1}
                    >
                      {name}
                    </Text>
                  </>
                );
                const championUsername = champion.username;
                // No profile to open without a username.
                return championUsername ? (
                  <Pressable
                    accessibilityLabel={`${name}, view profile`}
                    accessibilityRole="link"
                    className="min-h-11 flex-row items-center gap-2"
                    key={champion.userId}
                    onPress={() =>
                      navigation.navigate('PublicProfile', {
                        username: championUsername,
                      })
                    }
                  >
                    {content}
                  </Pressable>
                ) : (
                  <View
                    className="min-h-11 flex-row items-center gap-2"
                    key={champion.userId}
                  >
                    {content}
                  </View>
                );
              })}
            </View>
          </Row>
        ) : null}
        {viewer ? (
          <>
            {viewer.rank === null ? null : (
              <Row label="Rank">
                <Text className="text-foreground text-sm">
                  {seasonRankLabel(viewer.rank, viewer.players)}
                </Text>
              </Row>
            )}
            <Row label="Points">
              <Numeral tone="accent" variant="small">
                {viewer.points}
              </Numeral>
            </Row>
            {bestWeekend ? (
              <Row label="Best weekend">
                <Pressable
                  accessibilityLabel={`${bestWeekend.raceName}, ${bestWeekendFigure(bestWeekend)}`}
                  accessibilityRole="link"
                  className="min-h-11 flex-row items-center gap-2"
                  onPress={() =>
                    navigation.navigate('RaceDetail', {
                      raceSlug: bestWeekend.raceSlug,
                    })
                  }
                >
                  <FlagImage raceSlug={bestWeekend.raceSlug} />
                  <Text
                    className="text-foreground min-w-0 flex-1 text-sm"
                    numberOfLines={1}
                  >
                    {bestWeekend.raceName}
                  </Text>
                  <Text className="text-foreground text-sm">
                    {bestWeekendFigure(bestWeekend)}
                  </Text>
                </Pressable>
              </Row>
            ) : null}
          </>
        ) : null}
      </View>

      {viewer && username ? (
        <Pressable
          accessibilityRole="link"
          className="min-h-11 flex-row items-center gap-1 border-t border-border px-4 py-3 active:bg-broadcast-hover"
          onPress={() => {
            void WebBrowser.openBrowserAsync(
              siteUrl(seasonRecapPath(username, season)),
            );
          }}
        >
          <Text className="text-xs font-semibold text-accent">
            View your season recap
          </Text>
          <Ionicons color={colors.accent} name="arrow-forward" size={12} />
        </Pressable>
      ) : (
        <Pressable
          accessibilityRole="link"
          className="min-h-11 flex-row items-center gap-1 border-t border-border px-4 py-3 active:bg-broadcast-hover"
          onPress={() =>
            rootNav.navigate('LeaderboardTab', {
              screen: 'LeaderboardMain',
              params: { time: 'season' },
            })
          }
        >
          <Text className="text-xs font-semibold text-accent">
            Full standings
          </Text>
          <Ionicons color={colors.accent} name="arrow-forward" size={12} />
        </Pressable>
      )}
    </View>
  );
}

/** One label and value, as web's card lays out its `<dl>`. */
function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View className="min-h-11 flex-row items-center gap-3 border-t border-border px-4 py-1.5">
      <Text className="text-muted w-28 text-xs">{label}</Text>
      <View className="min-w-0 flex-1">{children}</View>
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
    <View className="gap-[3px]">
      <Pressable
        accessibilityRole="button"
        accessibilityHint="Opens the season leaderboard"
        onPress={() =>
          tabs.navigate('LeaderboardTab', {
            screen: 'LeaderboardMain',
            params: { time: 'season' },
          })
        }
        className="min-h-12 flex-row items-center justify-between gap-2 px-3 py-3 active:bg-broadcast-hover"
      >
        <Text className="text-foreground flex-1 text-lg font-extrabold">
          {board.season} final standings
        </Text>
        <Ionicons name="arrow-forward" color={colors.accent} size={20} />
      </Pressable>
      {board.entries.slice(0, 3).map((entry) => (
        <StandingRow
          entry={entry}
          key={entry.userId}
          final
          leaderPoints={board.entries[0]?.points}
          onPress={() =>
            navigation.navigate('PublicProfile', { username: entry.username })
          }
        />
      ))}
    </View>
  );
}
