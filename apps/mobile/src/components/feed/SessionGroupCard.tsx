import { useEffect, useState } from 'react';
import { Linking } from 'react-native';
import Animated, {
  Easing,
  LinearTransition,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { Ionicons } from '../ui/Ionicons';
import {
  type LiveBoard,
  type LivePlayer,
  liveSessionType,
  rankLiveGroup,
} from '@grandprixpicks/shared/liveSessionBoard';
import { SESSION_LABELS_FULL } from '@grandprixpicks/shared/sessions';
import type { SessionType } from '@grandprixpicks/shared/sessions';
import type { NavigationProp } from '@react-navigation/native';
import { useNavigation } from '@react-navigation/native';

import type { ConvexId } from '../../integrations/convex/api';
import { api } from '../../integrations/convex/api';
import { useQuery } from '../../integrations/convex/query';
import { captureAnalyticsEvent } from '../../lib/analytics';
import { shortRaceName } from '../../lib/raceNames';
import type { HomeStackParamList } from '../../navigation/types';
import { useDriverCard } from '../../providers/DriverCardProvider';
import { colors } from '../../theme/tokens';
import { AnimatedView, Pressable, Text, View } from '../../tw';
import { CodePlate } from '../night/CodePlate';
import { PlayerHelmet } from '../night/Helmet';
import { FlagImage } from '../ui/FlagImage';
import { FollowButton } from '../ui/FollowButton';
import type { FeedEvent } from './FeedEventCard';
import { feedPanel } from './FeedPanel';
import { H2HPicksDialog } from './H2HPicksDialog';
import { eventTotalPoints, formatRelativeTime } from './helpers';
import { EmptySlot, PickSlot, ResultSlot } from './PickSlot';

type SessionHeaderDriver = {
  code: string;
  displayName: string;
  team?: string;
  /** Identity, for the card a tapped chip opens. */
  number?: number;
  nationality?: string;
};

export type SessionHeader = {
  raceName: string;
  sessionType: string;
  raceSlug?: string;
  createdAt?: number;
  top5: Array<SessionHeaderDriver>;
  h2h?: Array<{
    team: string;
    winner: SessionHeaderDriver;
    loser: SessionHeaderDriver;
  }>;
};

type FeedLiveBoard = LiveBoard<ConvexId<'users'>>;
type FeedLivePlayer = LivePlayer<ConvexId<'users'>>;

/**
 * How long a place changing hands takes to slide, the same 420ms web's
 * `useReorderFlip` uses. Reanimated's layout transitions follow the system's
 * Reduce Motion setting on their own, so nothing slides for someone who asked
 * it not to.
 */
const REORDER = LinearTransition.duration(420).easing(
  Easing.bezier(0.22, 1, 0.36, 1),
);

function asSessionType(value: string | undefined): SessionType | null {
  if (
    value === 'quali' ||
    value === 'sprint_quali' ||
    value === 'sprint' ||
    value === 'race'
  ) {
    return value;
  }
  return null;
}

/**
 * The one mark that says an order is still moving. Steady for someone who
 * asked for reduced motion: a pulse beside live figures is exactly what they
 * turned off.
 */
function LiveDot() {
  const reduceMotion = useReducedMotion();
  const opacity = useSharedValue(1);
  useEffect(() => {
    if (reduceMotion) {
      opacity.set(1);
      return;
    }
    opacity.set(
      withRepeat(
        withTiming(0.35, { duration: 900, easing: Easing.inOut(Easing.ease) }),
        -1,
        true,
      ),
    );
  }, [opacity, reduceMotion]);
  const style = useAnimatedStyle(() => ({ opacity: opacity.get() }));
  return (
    <AnimatedView
      accessibilityElementsHidden
      className="h-2.5 w-2.5 rounded-full bg-accent"
      importantForAccessibility="no"
      style={style}
    />
  );
}

function ResultRow({ top5 }: { top5: SessionHeader['top5'] }) {
  return (
    /* Keyed by driver, so on a running order a car going from P4 to P2 is
       seen crossing the cells rather than appearing in one. A published
       result never reorders, so there the transition is inert. */
    <View className="flex-row gap-1.5">
      {top5.map((driver, i) => (
        <Animated.View
          key={driver.code}
          layout={REORDER}
          style={{ flex: 1, minWidth: 0 }}
        >
          <Text
            accessibilityElementsHidden
            className="text-muted text-center text-[14px] leading-[18px] font-black"
            importantForAccessibility="no"
            maxFontSizeMultiplier={1.2}
          >
            {i + 1}
          </Text>
          <View className="flex-row">
            <ResultSlot
              code={driver.code}
              displayName={driver.displayName}
              nationality={driver.nationality}
              number={driver.number}
              position={i + 1}
              team={driver.team}
            />
          </View>
        </Animated.View>
      ))}
    </View>
  );
}

function H2HWinnersRow({ h2h }: { h2h: NonNullable<SessionHeader['h2h']> }) {
  const { showDriver } = useDriverCard();
  return (
    <View className="gap-1.5">
      <Text className="text-muted text-[14px] font-bold">
        Beat their team-mate
      </Text>
      <View className="flex-row flex-wrap gap-1.5">
        {h2h.map((duel) => (
          // The plate names the winner, so that is whose card a tap opens.
          <Pressable
            accessibilityHint="Shows the driver's number, name and team"
            accessibilityLabel={`${duel.winner.displayName} beat ${duel.loser.displayName} (${duel.team})`}
            accessibilityRole="button"
            hitSlop={{ bottom: 3, top: 3 }}
            key={`${duel.team}-${duel.winner.code}-${duel.loser.code}`}
            onPress={() => showDriver(duel.winner)}
          >
            <CodePlate
              code={duel.winner.code}
              size="sm"
              team={duel.winner.team}
            />
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const VIDEO_LABELS: Record<SessionType, string> = {
  sprint_quali: 'Sprint qualifying highlights',
  sprint: 'Sprint highlights',
  quali: 'Qualifying highlights',
  race: 'Race highlights',
};

/**
 * The session's highlights, under its result, as web's `RaceVideoLinks`.
 * Opened as a YouTube URL rather than in the in-app browser, so the YouTube
 * app takes it where installed: F1's rights block most embedded players.
 */
function VideoLink({
  raceSlug,
  sessionType,
}: {
  raceSlug: string;
  sessionType: SessionType;
}) {
  const videos = useQuery(api.raceVideos.list, { raceSlug });
  const video = videos?.find((candidate) => candidate.kind === sessionType);
  if (!video?.videoId || !/^[A-Za-z0-9_-]{11}$/.test(video.videoId)) {
    return null;
  }
  const label = VIDEO_LABELS[sessionType];
  return (
    <Pressable
      accessibilityHint="Opens YouTube"
      accessibilityLabel={label}
      accessibilityRole="link"
      className="min-h-[44px] flex-row items-center gap-2 self-start px-3 pb-2 active:opacity-70"
      onPress={() => {
        captureAnalyticsEvent('race_video_clicked', {
          video_id: video.videoId,
          video_kind: sessionType,
          race_slug: raceSlug,
        });
        void Linking.openURL(
          `https://www.youtube.com/watch?v=${video.videoId}`,
        );
      }}
    >
      <Ionicons color={colors.accent} name="play-circle" size={20} />
      <Text className="text-[16px] font-black text-accent">{label}</Text>
    </Pressable>
  );
}

function SessionSeparator({
  session,
  pending = false,
  live = false,
}: {
  session: SessionHeader;
  /** Every row is a locked set of picks, waiting on the result. */
  pending?: boolean;
  /** The five in `session.top5` are the running order, not the result. */
  live?: boolean;
}) {
  const navigation = useNavigation<NavigationProp<HomeStackParamList>>();
  const label =
    SESSION_LABELS_FULL[session.sessionType as SessionType] ??
    session.sessionType;
  const hasResult = session.top5.length > 0;
  // "As it stands", not "Result": these five are the order on track this
  // second, and the same five cells directly above everyone's picks is exactly
  // where that could be misread.
  const sessionLine = live
    ? `${label} as it stands`
    : hasResult
      ? label
      : pending
        ? `${label}, waiting for results`
        : label;
  // The title row is the link; the results under it are not part of it. As
  // one labelled Pressable the whole header read as "<race>, <session>" and
  // the five result chips and team-mate winners inside it were unreachable
  // to VoiceOver.
  const titleRow = (
    <View className="min-h-[56px] flex-row items-center gap-2.5 px-3 py-2.5">
      {session.raceSlug ? <FlagImage raceSlug={session.raceSlug} /> : null}
      <View className="min-w-0 flex-1">
        <Text
          className="text-foreground text-[21px] leading-[25px] font-black"
          numberOfLines={1}
        >
          {shortRaceName(session.raceName)}
        </Text>
        <Text className="text-muted text-[15px] leading-[19px] font-bold">
          {sessionLine}
        </Text>
      </View>
      {live ? (
        <View className="flex-row items-center gap-1.5">
          <LiveDot />
          <Text className="text-[15px] font-black text-accent">Live</Text>
        </View>
      ) : session.createdAt ? (
        <Text className="text-muted text-[14px]">
          {formatRelativeTime(session.createdAt)}
        </Text>
      ) : null}
    </View>
  );

  return (
    <>
      {session.raceSlug ? (
        <Pressable
          accessibilityLabel={`${session.raceName}, ${sessionLine}`}
          accessibilityRole="button"
          onPress={() =>
            navigation.navigate('RaceDetail', { raceSlug: session.raceSlug! })
          }
        >
          {titleRow}
        </Pressable>
      ) : (
        titleRow
      )}
      {hasResult ? (
        <View className="gap-3 px-3 pb-3">
          <ResultRow top5={session.top5} />
          {session.h2h && session.h2h.length > 0 ? (
            <H2HWinnersRow h2h={session.h2h} />
          ) : null}
        </View>
      ) : null}
    </>
  );
}

function SessionLeaderboardRow({
  event,
  isViewer,
  teamOrder,
  live,
  isFollowing,
}: {
  event: FeedEvent;
  isViewer: boolean;
  teamOrder?: readonly string[];
  /**
   * Whether the viewer follows this row's player; `undefined` until that is
   * known. The feed is topped up with nearby players the viewer does not
   * follow (web's `SessionGroup` has the same button for the same reason).
   */
  isFollowing?: boolean;
  /**
   * This player's score against the running order, while the session is still
   * on track. It stands in for the published numbers the row normally reads
   * off the event, which do not exist yet.
   */
  live?: FeedLivePlayer;
}) {
  const navigation = useNavigation<NavigationProp<HomeStackParamList>>();
  const [h2hOpen, setH2hOpen] = useState(false);
  // Latched for the life of the row, so the button stays to say "Following"
  // after the tap instead of vanishing from under the thumb.
  const [offersFollow, setOffersFollow] = useState(false);
  if (!offersFollow && !isViewer && isFollowing === false) {
    setOffersFollow(true);
  }
  // A locked set of picks has nothing to total yet: no "+0" beside it.
  const scored = live !== undefined || event.points !== undefined;
  const total = live ? live.total : eventTotalPoints(event);
  const picks = [...(live?.picks ?? event.picks ?? [])].sort(
    (a, b) => a.predictedPosition - b.predictedPosition,
  );
  const sessionType = asSessionType(event.sessionType);
  const canOpenH2h = Boolean(event.userId && event.raceId && sessionType);
  const name = event.displayName ?? event.username ?? 'A player';
  // Live has no denominator: duels are settled as the cars cross the line,
  // so "3/11" would read as eight lost duels when eight are still being raced.
  const h2hLabel = live
    ? `Team-mates ${live.h2hPoints}`
    : event.h2hScore
      ? `Team-mates ${event.h2hScore.correctPicks}/${event.h2hScore.totalPicks}`
      : 'Team-mates';

  function openProfile() {
    if (event.username) {
      navigation.navigate('PublicProfile', { username: event.username });
    }
  }

  return (
    <>
      <View
        className={`gap-2 border-t-[3px] border-ink px-3 py-2.5 ${
          isViewer ? 'bg-accent' : 'bg-row-hover'
        }`}
      >
        <View className="flex-row items-center gap-2">
          <Pressable
            accessibilityLabel={`${name}'s profile`}
            accessibilityRole="button"
            className="shrink-0"
            disabled={!event.username}
            onPress={openProfile}
          >
            <PlayerHelmet
              player={{
                userId: String(event.userId ?? name),
                helmetColor: event.helmetColor,
                carColor: event.carColor,
                accessory: event.accessory,
              }}
              size={42}
            />
          </Pressable>
          {/* Duels sit under the name, so Follow never squeezes it. */}
          <View className="min-w-0 flex-1 items-start gap-1">
            <Pressable
              accessibilityRole="button"
              className="min-w-0 self-stretch"
              disabled={!event.username}
              onPress={openProfile}
            >
              <Text
                className={`text-[17px] leading-[21px] font-bold ${isViewer ? 'text-ink' : 'text-foreground'}`}
                numberOfLines={2}
              >
                {name}
              </Text>
            </Pressable>
            {canOpenH2h ? (
              <Pressable
                accessibilityLabel={
                  live || !event.h2hScore
                    ? h2hLabel
                    : `Team-mates, ${event.h2hScore.correctPicks} of ${event.h2hScore.totalPicks}`
                }
                accessibilityRole="button"
                className="rounded-full border-[3px] border-ink bg-panel px-2 active:bg-panel-deep"
                hitSlop={{ bottom: 10, right: 12, top: 2 }}
                onPress={() => setH2hOpen(true)}
              >
                <Text
                  adjustsFontSizeToFit
                  className="text-foreground text-[14px] font-black"
                  maxFontSizeMultiplier={1.2}
                  minimumFontScale={0.8}
                  numberOfLines={1}
                >
                  {h2hLabel}
                </Text>
              </Pressable>
            ) : null}
          </View>
          {offersFollow && event.userId ? (
            <FollowButton
              compact
              followeeId={event.userId}
              isFollowing={isFollowing}
              source="feed_row"
            />
          ) : null}
          {scored ? (
            <Text
              accessibilityLabel={`${total} ${total === 1 ? 'point' : 'points'}`}
              className={`shrink-0 text-[24px] leading-[28px] font-black ${isViewer ? 'text-ink' : 'text-foreground'}`}
              maxFontSizeMultiplier={1.2}
            >
              {total}
            </Text>
          ) : null}
        </View>

        <View className="flex-row gap-1.5">
          {Array.from({ length: 5 }, (_, i) => {
            const pick = picks[i];
            return pick ? (
              <PickSlot
                code={pick.code}
                displayName={pick.displayName}
                key={pick.predictedPosition}
                nationality={
                  'nationality' in pick ? pick.nationality : undefined
                }
                number={'number' in pick ? pick.number : undefined}
                points={scored ? pick.points : undefined}
                predictedPosition={pick.predictedPosition}
                team={pick.team}
              />
            ) : (
              <EmptySlot key={`empty-${i}`} />
            );
          })}
        </View>
      </View>

      {h2hOpen && event.raceId && sessionType && event.userId ? (
        <H2HPicksDialog
          displayName={name}
          onClose={() => setH2hOpen(false)}
          raceId={event.raceId}
          sessionType={sessionType}
          teamOrder={teamOrder}
          userId={event.userId}
        />
      ) : null}
    </>
  );
}

/**
 * One race session's feed events under a shared header, as web's
 * `SessionGroup`. Three states, one layout:
 *
 * - scored: the result, then the players ranked by total;
 * - live (race and sprint only): the running order, the players ranked
 *   against it and re-ranked as places change hands;
 * - pending: everyone's locked picks, awaiting the result.
 */
export function SessionGroupCard({
  session,
  events,
  viewerId,
  followedIds,
}: {
  session: SessionHeader;
  events: FeedEvent[];
  viewerId?: ConvexId<'users'>;
  /** Everyone the viewer follows, for the Follow button on the other rows. */
  followedIds?: ReadonlySet<string>;
}) {
  function followStateFor(event: FeedEvent) {
    return followedIds && event.userId
      ? followedIds.has(event.userId)
      : undefined;
  }
  const isScored =
    session.top5.length > 0 &&
    events.every(
      (e) =>
        (e.type === 'score_published' || e.type === 'results_amended') &&
        e.points !== undefined,
    );
  // Every row can open the H2H dialog, and the order has to be in hand before
  // it opens or its placeholder rows sort by last season and reshuffle.
  const teamOrder = useQuery(api.f1Standings.getConstructorOrder, {});

  /*
   * Every player the group is about, so the board comes back scored for all
   * of them in one read. Sorted so the args are stable across renders: the
   * feed's own order shuffles as events arrive, and an unstable arg is a new
   * subscription each time.
   */
  const raceId = events.find((event) => event.raceId)?.raceId;
  const liveType = liveSessionType(
    events.find((event) => event.sessionType)?.sessionType,
  );
  const userIds = [
    ...new Set(events.flatMap((event) => (event.userId ? [event.userId] : []))),
  ].sort();
  const liveBoard = useQuery(
    api.liveScoring.getLiveSessionBoard,
    !isScored && raceId && liveType && userIds.length > 0
      ? { raceId, sessionType: liveType, userIds }
      : 'skip',
  ) as FeedLiveBoard | null | undefined;

  const sessionWithTime = {
    ...session,
    // Newest first, so the group carries its latest activity.
    createdAt: events[0]?.createdAt,
  };
  function isViewer(event: FeedEvent) {
    return Boolean(viewerId && event.userId === viewerId);
  }

  if (!isScored) {
    const live = rankLiveGroup(events, liveBoard);

    if (live && liveBoard) {
      return (
        <View className={feedPanel}>
          <SessionSeparator
            live
            session={{
              ...sessionWithTime,
              top5: liveBoard.top5.map((driver) => ({
                ...driver,
                team: driver.team ?? undefined,
              })),
              // No live duel band: a car ahead on lap 30 has not won anything.
              // Each player's own duels are one tap away on their row.
              h2h: undefined,
            }}
          />
          {live.events.map((event) => (
            <Animated.View key={event._id} layout={REORDER}>
              <SessionLeaderboardRow
                event={event}
                isFollowing={followStateFor(event)}
                isViewer={isViewer(event)}
                live={live.playerFor(event)}
                teamOrder={teamOrder}
              />
            </Animated.View>
          ))}
          {/* Every number above this line moves, and a position read as a
              result is the one misreading to rule out. */}
          <Text className="text-muted border-t-[3px] border-ink px-3 py-2.5 text-[14px]">
            The order can still change
          </Text>
        </View>
      );
    }

    return (
      <View className={feedPanel}>
        <SessionSeparator
          pending={events.every((event) => event.type === 'session_locked')}
          session={sessionWithTime}
        />
        {events.map((event) => (
          <SessionLeaderboardRow
            event={event}
            isFollowing={followStateFor(event)}
            isViewer={isViewer(event)}
            key={event._id}
            teamOrder={teamOrder}
          />
        ))}
      </View>
    );
  }

  // Best total (Top 5 + H2H) first. The order is the whole statement; the
  // positions themselves belong to the leaderboard.
  const ranked = [...events].sort(
    (a, b) => eventTotalPoints(b) - eventTotalPoints(a),
  );
  const videoType = asSessionType(session.sessionType);

  return (
    <View className={feedPanel}>
      <SessionSeparator session={sessionWithTime} />
      {session.raceSlug && videoType ? (
        <VideoLink raceSlug={session.raceSlug} sessionType={videoType} />
      ) : null}
      {ranked.map((event) => (
        <SessionLeaderboardRow
          event={event}
          isFollowing={followStateFor(event)}
          isViewer={isViewer(event)}
          key={event._id}
          teamOrder={teamOrder}
        />
      ))}
    </View>
  );
}
