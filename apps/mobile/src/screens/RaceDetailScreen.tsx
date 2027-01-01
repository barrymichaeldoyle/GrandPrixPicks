import { getCircuitForRace } from '@grandprixpicks/shared/circuits';
import { SESSION_LABELS } from '@grandprixpicks/shared/sessions';
import type { SessionType } from '@grandprixpicks/shared/sessions';
import { PrimaryButton } from '../components/ui/PrimaryButton';
import { sessionTime } from '../lib/sessionTime';
import type { NavigationProp } from '@react-navigation/native';
import { useNavigation } from '@react-navigation/native';
import { useState } from 'react';

import { useQuery } from '../integrations/convex/query';

import { Kerb } from '../components/night/Kerb';
import { PillSwitch } from '../components/night/PillSwitch';
import { AllPicks } from '../components/races/AllPicks';
import {
  PracticeResultsSheet,
  type ResultTab,
} from '../components/races/practice-results-sheet';
import { hasWeekendPage } from '@grandprixpicks/shared/raceContent';
import { RaceNews } from '../components/races/RaceNews';
import { SessionRow } from '../components/races/SessionRows';
import { WeekendScore, WeekendTable } from '../components/races/WeekendTable';
import { YourPicks } from '../components/races/YourPicks';
import { RaceDetailHero } from '../components/races/RaceDetailHero';
import { ChampionshipContext } from '../components/races/ChampionshipContext';
import { CircuitLapMap } from '../components/races/CircuitLapMap';
import { PreSeasonTesting } from '../components/races/PreSeasonTesting';
import { TrackStory } from '../components/races/TrackStory';
import { LoadingScreen } from '../components/ui/LoadingScreen';
import { LockBadge } from '../components/ui/LockBadge';
import { PageHeader } from '../components/ui/PageHeader';
import { api } from '../integrations/convex/api';
import { useUserDateFormat } from '../lib/dates';
import { paneWidths, READABLE_COLUMN } from '../lib/layout';
import { formatCountdown, getLockStatusViewModel } from '../lib/lockTime';
import {
  ColumnWidth,
  useContentWidth,
  useLayoutClass,
} from '../lib/useLayoutClass';
import { useCountdownNow } from '../lib/useNow';
import { mapConvexRaceToWeekend } from '../lib/races';
import { useRaceWeekends } from '../lib/useRaceWeekends';
import type { RootTabParamList } from '../navigation/types';
import { useMobileConfig } from '../providers/mobile-config';

import { ScrollView, Text, View } from '../tw';

// Registered in the Home and More stacks. Only the slug matters,
// so it is typed independently of any one stack.
type Props = {
  route: { params: { raceSlug: string } };
};

/** Short enough to stand beside three plates. */
const PRACTICE_LABELS: Record<string, string> = {
  fp1: 'Practice 1',
  fp2: 'Practice 2',
  fp3: 'Practice 3',
};

const SESSION_ORDER: SessionType[] = [
  'sprint_quali',
  'sprint',
  'quali',
  'race',
];
export function RaceDetailScreen({ route }: Props) {
  const { convexEnabled } = useMobileConfig();
  const { races, isLoading: racesLoading } = useRaceWeekends();
  const { settings } = useUserDateFormat();
  const [clock, setClock] = useState<'local' | 'track'>('local');
  const rootNav = useNavigation<NavigationProp<RootTabParamList>>();
  const [pickedSession, setPickedSession] = useState<SessionType | null>(null);
  const [resultsSheet, setResultsSheet] = useState<ResultTab | null>(null);
  const twoColumns = useLayoutClass() === 'expanded';
  const panes = paneWidths(useContentWidth());

  const raceIndex = races.findIndex(
    (item) => item.slug === route.params.raceSlug,
  );
  const raceDoc = useQuery(
    api.races.getRaceBySlug,
    convexEnabled ? { slug: route.params.raceSlug } : 'skip',
  );
  // `races` is the current season only. A link to an earlier season's race
  // (an old notification, a shared result) is found by its slug.
  const race =
    raceIndex >= 0
      ? races[raceIndex]
      : raceDoc
        ? (mapConvexRaceToWeekend(raceDoc) ?? undefined)
        : undefined;
  // Every second only inside the last day before a session; see useCountdownNow.
  const now = useCountdownNow(
    (race?.sessions ?? []).map((s) => new Date(s.startsAt).getTime()),
  );

  // Only the next race takes picks, and not before its season opens for
  // weekend picks (`weekendPicksOpenAt`): `getNextRace` is null until then.
  const nextRace = useQuery(api.races.getNextRace, convexEnabled ? {} : 'skip');
  const actualTop5BySession = useQuery(
    api.results.getEnrichedTop5BySession,
    convexEnabled && raceDoc ? { raceId: raceDoc._id } : 'skip',
  );
  const myScoresBySession = useQuery(
    api.results.getMyScoresForRace,
    convexEnabled && raceDoc ? { raceId: raceDoc._id } : 'skip',
  );
  // Sessions whose picks a lock wrote from the viewer's default picks. Only a
  // locked session can have them, and only a published one shows picks here.
  const hasPublishedSession = SESSION_ORDER.some(
    (type) => (actualTop5BySession?.[type]?.length ?? 0) > 0,
  );
  const defaultApplied = useQuery(
    api.defaultPicks.getMyDefaultAppliedForRace,
    convexEnabled && raceDoc && hasPublishedSession
      ? { raceId: raceDoc._id }
      : 'skip',
  );
  const practiceResults = useQuery(
    api.practiceResults.getPracticeResultsForRace,
    convexEnabled && raceDoc ? { raceId: raceDoc._id } : 'skip',
  );

  // The grid of this race's own round, for the colours of the viewer's picks.
  const drivers = useQuery(
    api.drivers.listDrivers,
    convexEnabled && raceDoc && hasPublishedSession
      ? {
          includeNotRacing: true,
          round: raceDoc.round,
          season: raceDoc.season,
        }
      : 'skip',
  );
  const me = useQuery(api.users.me, convexEnabled ? {} : 'skip');

  if (racesLoading || (!race && convexEnabled && raceDoc === undefined)) {
    return <LoadingScreen />;
  }

  if (!race) {
    return (
      <View className="flex-1 px-4 pt-3">
        <PageHeader title="Race not found" />
      </View>
    );
  }

  const isPredictable =
    raceDoc != null &&
    raceDoc.status === 'upcoming' &&
    nextRace?._id === raceDoc._id;
  const hasOpenSession =
    isPredictable &&
    race.sessions.some((s) => new Date(s.startsAt).getTime() - now > 0);

  const publishedSessions: SessionType[] = SESSION_ORDER.filter(
    (type) => (actualTop5BySession?.[type]?.length ?? 0) > 0,
  );
  const roster = new Map(
    (drivers ?? []).map((driver) => [
      driver.code,
      { team: driver.team, nationality: driver.nationality },
    ]),
  );
  const podium = (actualTop5BySession?.race ?? [])
    .slice(0, 3)
    .map((driver, index) => ({
      code: driver.code,
      mood: index === 0 ? ('happy' as const) : ('ok' as const),
      nationality: driver.nationality,
      team: driver.team,
    }));
  const finished = podium.length > 0;
  const weekendPage = raceDoc != null && hasWeekendPage(raceDoc);

  // The viewer's own finished sessions, opening on the latest one.
  const playedSessions = publishedSessions.filter(
    (type) => (myScoresBySession?.[type]?.enrichedBreakdown.length ?? 0) > 0,
  );
  const picksSession =
    pickedSession && playedSessions.includes(pickedSession)
      ? pickedSession
      : playedSessions.at(-1);
  const myScore = picksSession ? myScoresBySession?.[picksSession] : null;

  const trackZone = getCircuitForRace(race.slug)?.timeZone;
  const locality = getCircuitForRace(race.slug)?.locality;
  const canSwitch =
    trackZone !== undefined &&
    publishedSessions.length < race.sessions.length &&
    trackZone !==
      (settings.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone);
  const nextToLock = isPredictable
    ? race.sessions.find((s) => new Date(s.startsAt).getTime() > now)?.type
    : undefined;

  const sessionRows = race.sessions.map((session) => {
    const msRemaining = new Date(session.startsAt).getTime() - now;
    const formatted = sessionTime(
      session.startsAt,
      settings,
      canSwitch && clock === 'track' ? trackZone : undefined,
    );
    const top3 = actualTop5BySession?.[session.type]?.slice(0, 3);
    const isNext = session.type === nextToLock;
    return (
      <SessionRow
        day={formatted.day}
        key={session.type}
        label={SESSION_LABELS[session.type]}
        next={isNext}
        note={
          msRemaining <= 0 ? (
            <LockBadge lockStatus={getLockStatusViewModel(msRemaining, now)} />
          ) : isNext ? (
            <Text className="text-[15px] font-bold text-ink">
              Locks in {formatCountdown(msRemaining)}
            </Text>
          ) : null
        }
        onPress={() => setResultsSheet(session.type)}
        time={msRemaining <= 0 ? undefined : formatted.time}
        top3={top3}
      />
    );
  });
  const practiceRows = (practiceResults ?? []).map((result) => (
    <SessionRow
      key={result.sessionType}
      label={PRACTICE_LABELS[result.sessionType] ?? result.sessionType}
      onPress={() => setResultsSheet(result.sessionType)}
      top3={result.entries.slice(0, 3)}
    />
  ));

  const hero = (
    <>
      <RaceDetailHero podium={podium} race={race} />
      {weekendPage && !finished ? <CircuitLapMap raceSlug={race.slug} /> : null}
    </>
  );
  // Before the race the weekend reads in the order it runs. Once it is over
  // the race is what people came for, so it goes first.
  const sessions = (
    <View className="gap-2">
      {canSwitch ? (
        <PillSwitch
          accessibilityLabel="Session times"
          onChange={setClock}
          options={[
            { value: 'local', label: 'Your time' },
            {
              value: 'track',
              label: locality ? `${locality} time` : 'Track time',
            },
          ]}
          value={clock}
        />
      ) : null}
      {finished
        ? [...[...sessionRows].reverse(), ...practiceRows]
        : [...practiceRows, ...sessionRows]}
      {hasOpenSession ? (
        <View className="pt-2">
          <PrimaryButton
            label="Make your picks"
            onPress={() => rootNav.navigate('HomeTab', { screen: 'HomeMain' })}
          />
        </View>
      ) : null}
    </View>
  );
  const you =
    raceDoc && picksSession && myScore ? (
      <View className="gap-4">
        <WeekendScore raceId={raceDoc._id} />
        <YourPicks
          isDefault={defaultApplied?.top5.includes(picksSession) ?? false}
          onSession={setPickedSession}
          picks={myScore.enrichedBreakdown}
          points={myScore.points}
          raceId={raceDoc._id}
          roster={roster}
          session={picksSession}
          sessions={playedSessions}
        />
      </View>
    ) : null;
  const everyone =
    raceDoc && publishedSessions.length > 0 ? (
      <WeekendTable raceId={raceDoc._id} />
    ) : null;
  const allPicks = raceDoc ? (
    <AllPicks
      raceId={raceDoc._id}
      raceSlug={race.slug}
      viewer={
        me
          ? {
              userId: me._id,
              helmetColor: me.helmetColor,
              carColor: me.carColor,
              accessory: me.accessory,
            }
          : null
      }
    />
  ) : null;
  // The reading sections come last, past the kerb, as on web
  // (`docs/race-weekend-page.md`): the weekend's news, the track, the season
  // opener's testing, then the championship.
  const over =
    raceDoc?.status === 'finished' || raceDoc?.status === 'cancelled';
  const reading = raceDoc && weekendPage && (
    <>
      <RaceNews raceName={race.name} raceSlug={race.slug} />
      <TrackStory raceSlug={race.slug} withMap={finished} />
      <PreSeasonTesting raceFinished={over} raceSlug={race.slug} />
      <ChampionshipContext
        now={now}
        raceFinished={over}
        raceStartAt={raceDoc.raceStartAt}
        season={raceDoc.season}
      />
    </>
  );
  // One sheet for every row above: it is not inside any of them, so a weekend
  // with no practice data still has it.
  const sheet = raceDoc ? (
    <PracticeResultsSheet
      initialSession={resultsSheet ?? undefined}
      onClose={() => setResultsSheet(null)}
      raceId={raceDoc._id}
      raceName={race.name}
      raceSlug={race.slug}
      visible={resultsSheet !== null}
    />
  ) : null;

  if (twoColumns) {
    return (
      <ScrollView
        className="flex-1"
        contentContainerClassName="flex-row justify-center pb-8 pt-3"
        showsVerticalScrollIndicator={false}
      >
        <ColumnWidth.Provider value={panes.main}>
          <View className="gap-8 px-4" style={{ width: panes.main }}>
            {hero}
            {you}
            {allPicks}
            {reading}
          </View>
        </ColumnWidth.Provider>
        <ColumnWidth.Provider value={panes.side}>
          <View className="gap-8 px-4" style={{ width: panes.side }}>
            {sessions}
            {everyone}
          </View>
        </ColumnWidth.Provider>
        {sheet}
      </ScrollView>
    );
  }

  return (
    <ScrollView
      className="flex-1"
      contentContainerClassName="grow"
      showsVerticalScrollIndicator={false}
    >
      <View className="gap-8 px-4 pt-3 pb-8" style={READABLE_COLUMN}>
        {hero}
        {sessions}
        {you}
        {everyone}
        {allPicks}
      </View>
      {reading ? (
        <View className="grow bg-surface">
          <Kerb />
          <View className="gap-9 px-4 pt-6 pb-10" style={READABLE_COLUMN}>
            {reading}
          </View>
        </View>
      ) : null}
      {sheet}
    </ScrollView>
  );
}
