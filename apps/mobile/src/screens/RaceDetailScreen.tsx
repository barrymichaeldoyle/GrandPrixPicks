import { PRACTICE_SESSION_LABELS } from '@grandprixpicks/shared/practice';
import { getCircuitForRace } from '@grandprixpicks/shared/circuits';
import { SESSION_LABELS } from '@grandprixpicks/shared/sessions';
import type { SessionType } from '@grandprixpicks/shared/sessions';
import { SegmentedTabs } from '../components/ui/SegmentedTabs';
import { PrimaryButton } from '../components/ui/PrimaryButton';
import { sessionTime } from '../lib/sessionTime';
import type { NavigationProp } from '@react-navigation/native';
import { useNavigation } from '@react-navigation/native';
import { useState } from 'react';

import { useQuery } from '../integrations/convex/query';

import { CompactPracticeRow } from '../components/races/CompactPracticeRow';
import {
  PracticeResultsSheet,
  type ResultTab,
} from '../components/races/practice-results-sheet';
import { hasWeekendPage } from '@grandprixpicks/shared/raceContent';
import { GuestWeekendNews } from '../components/home/GuestWeekendNews';
import { RaceDetailHero } from '../components/races/RaceDetailHero';
import { ChampionshipContext } from '../components/races/ChampionshipContext';
import { CircuitLapMap } from '../components/races/CircuitLapMap';
import { PreSeasonTesting } from '../components/races/PreSeasonTesting';
import { TrackStory } from '../components/races/TrackStory';
import { SessionResultsCard } from '../components/races/SessionResultsCard';
import { CountdownText } from '../components/ui/CountdownText';
import { LoadingScreen } from '../components/ui/LoadingScreen';
import { LockBadge } from '../components/ui/LockBadge';
import { PageHeader } from '../components/ui/PageHeader';
import { api } from '../integrations/convex/api';
import { useUserDateFormat } from '../lib/dates';
import { RAIL_WIDTH, READABLE_COLUMN, READABLE_MAX_WIDTH } from '../lib/layout';
import { getLockStatusViewModel } from '../lib/lockTime';
import { useLayoutClass } from '../lib/useLayoutClass';
import { useCountdownNow } from '../lib/useNow';
import { mapConvexRaceToWeekend } from '../lib/races';
import { useRaceWeekends } from '../lib/useRaceWeekends';
import type { RootTabParamList } from '../navigation/types';
import { useMobileConfig } from '../providers/mobile-config';

import { Pressable, ScrollView, Text, View } from '../tw';

// Registered in the Home and More stacks. Only the slug matters,
// so it is typed independently of any one stack.
type Props = {
  route: { params: { raceSlug: string } };
};

const PRACTICE_PREVIEW_ROWS = 5;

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
  const [resultsSheet, setResultsSheet] = useState<ResultTab | null>(null);
  const twoColumns = useLayoutClass() === 'expanded';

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

  if (racesLoading || (!race && convexEnabled && raceDoc === undefined)) {
    return <LoadingScreen />;
  }

  if (!race) {
    return (
      <View className="flex-1 bg-page px-4 pt-3">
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
    (type) =>
      Array.isArray(actualTop5BySession?.[type]) &&
      (actualTop5BySession?.[type]?.length ?? 0) > 0,
  );

  // The race itself (hero, results, practice) and its timetable. In two
  // columns the timetable and the way to the picks sit beside the results, so
  // a finished weekend's classification is not pushed below a schedule that
  // has already run.
  const raceColumn = (
    <>
      <RaceDetailHero race={race} round={race.round} />

      {/* The circuit map, as web draws it beside the race name. */}
      {raceDoc && hasWeekendPage(raceDoc) ? (
        <CircuitLapMap raceSlug={race.slug} />
      ) : null}

      {publishedSessions.length > 0 ? (
        <View className="gap-2">
          <Text
            accessibilityRole="header"
            className="text-foreground text-lg font-bold"
          >
            Results
          </Text>
          <View className="gap-1">
            {publishedSessions.map((sessionType, i) => {
              const actual = actualTop5BySession?.[sessionType] ?? [];
              const myScore = myScoresBySession?.[sessionType] ?? null;
              return (
                <View key={`results-${sessionType}`}>
                  {i > 0 ? <View className="my-3 h-px bg-border" /> : null}
                  <SessionResultsCard
                    actual={actual}
                    isDefault={
                      defaultApplied?.top5.includes(sessionType) ?? false
                    }
                    pickBreakdown={myScore?.enrichedBreakdown}
                    session={sessionType}
                    totalPoints={myScore?.points}
                  />
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Full ${SESSION_LABELS[sessionType]} results`}
                    className="min-h-11 justify-center px-3 active:bg-broadcast-hover"
                    hitSlop={8}
                    onPress={() => setResultsSheet(sessionType)}
                  >
                    <Text className="text-xs font-semibold text-accent">
                      Full results →
                    </Text>
                  </Pressable>
                </View>
              );
            })}
          </View>
        </View>
      ) : null}

      {(practiceResults?.length ?? 0) > 0 ? (
        <View className="gap-2">
          <Text className="text-muted pb-0.5 text-xs font-medium">
            Practice
          </Text>
          <View className="overflow-hidden rounded-lg border border-border">
            {practiceResults?.map((result) => (
              <View key={result.sessionType}>
                <Text className="bg-surface px-3 py-2 text-xs font-extrabold text-accent">
                  {result.sessionType in PRACTICE_SESSION_LABELS
                    ? PRACTICE_SESSION_LABELS[
                        result.sessionType as keyof typeof PRACTICE_SESSION_LABELS
                      ]
                    : result.sessionType}
                </Text>
                <View className="px-3">
                  {result.entries
                    .slice(0, PRACTICE_PREVIEW_ROWS)
                    .map((entry, index) => (
                      <View key={entry.driverNumber}>
                        {index > 0 ? <View className="h-px bg-border" /> : null}
                        <CompactPracticeRow entry={entry} fill="elevated" />
                      </View>
                    ))}
                </View>
                {result.entries.length > PRACTICE_PREVIEW_ROWS ? (
                  <Pressable
                    accessibilityRole="button"
                    className="border-t border-border px-3 py-2.5 active:opacity-70"
                    onPress={() => setResultsSheet(result.sessionType)}
                  >
                    <Text className="text-xs font-semibold text-accent">
                      Full results →
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            ))}
          </View>
        </View>
      ) : null}

      {/* One sheet for the Results cards and the Practice block: it is not
          inside either, so a weekend with no practice data still has it. */}
      {raceDoc ? (
        <PracticeResultsSheet
          initialSession={resultsSheet ?? undefined}
          onClose={() => setResultsSheet(null)}
          raceId={raceDoc._id}
          raceName={race.name}
          raceSlug={race.slug}
          visible={resultsSheet !== null}
        />
      ) : null}
    </>
  );
  // The reading sections go after the timetable and the way to the picks on
  // a phone, as on web: a circuit essay above them pushed the picks button
  // several screens down.
  const readingSections = (
    <>
      {/* The race weekend page's sections, as on web (2027 on,
          `docs/race-weekend-page.md`): the weekend's news, the track, the
          season opener's pre-season testing, then the championship. */}
      {raceDoc && hasWeekendPage(raceDoc) ? (
        <>
          <GuestWeekendNews raceName={race.name} raceSlug={race.slug} />
          <TrackStory raceSlug={race.slug} />
          <PreSeasonTesting
            raceSlug={race.slug}
            raceFinished={
              raceDoc.status === 'finished' || raceDoc.status === 'cancelled'
            }
          />
          <ChampionshipContext
            now={now}
            raceFinished={
              raceDoc.status === 'finished' || raceDoc.status === 'cancelled'
            }
            raceStartAt={raceDoc.raceStartAt}
            season={raceDoc.season}
          />
        </>
      ) : null}
    </>
  );
  const circuit = getCircuitForRace(race.slug);
  const trackZone = circuit?.timeZone;
  const canSwitch =
    trackZone &&
    trackZone !==
      (settings.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone);
  const scheduleColumn = (
    <>
      <View className="gap-2">
        <Text
          accessibilityRole="header"
          className="text-foreground text-lg font-bold"
        >
          Weekend schedule
        </Text>
        {canSwitch ? (
          <SegmentedTabs
            value={clock}
            onChange={setClock}
            options={[
              { value: 'local', label: 'Your time' },
              {
                value: 'track',
                label: circuit.locality
                  ? `${circuit.locality} time`
                  : 'Track time',
              },
            ]}
          />
        ) : null}
        <View>
          {race.sessions.map((session, i) => {
            const msRemaining = new Date(session.startsAt).getTime() - now;
            const lockStatus = getLockStatusViewModel(msRemaining, now);
            const formatted = sessionTime(
              session.startsAt,
              settings,
              canSwitch && clock === 'track' ? trackZone : undefined,
            );
            const isPublished = publishedSessions.includes(
              session.type as SessionType,
            );

            return (
              <View key={session.type}>
                {i > 0 ? <View className="h-px bg-border" /> : null}
                <View className="flex-row flex-wrap items-center justify-between gap-2 bg-broadcast-row px-3 py-3">
                  <View className="min-w-32 flex-1 gap-1">
                    <Text className="text-foreground text-sm font-bold">
                      {SESSION_LABELS[session.type]}
                    </Text>
                    <Text className="text-xs text-broadcast-muted">
                      {formatted.day}
                    </Text>
                  </View>
                  <View className="items-end gap-1">
                    <Text
                      className="text-foreground text-lg font-bold"
                      style={{ fontVariant: ['tabular-nums'] }}
                    >
                      {formatted.time}
                    </Text>
                    <View className="flex-row items-center gap-2">
                      {isPublished ? (
                        <Text className="text-xs font-extrabold text-accent">
                          Finished
                        </Text>
                      ) : !isPredictable && !lockStatus.isLocked ? null : (
                        <>
                          <LockBadge lockStatus={lockStatus} />
                          {!lockStatus.isLocked ? (
                            <CountdownText
                              lockStatus={lockStatus}
                              msRemaining={msRemaining}
                            />
                          ) : null}
                        </>
                      )}
                    </View>
                  </View>
                </View>
              </View>
            );
          })}
        </View>
      </View>

      {hasOpenSession ? (
        <PrimaryButton
          label="Make your picks"
          onPress={() => rootNav.navigate('HomeTab', { screen: 'HomeMain' })}
        />
      ) : null}
    </>
  );

  if (twoColumns) {
    return (
      <ScrollView
        className="flex-1 bg-page"
        contentContainerClassName="flex-row justify-center gap-8 px-4 pb-8 pt-3"
        showsVerticalScrollIndicator={false}
      >
        <View
          className="gap-[22px]"
          style={{ flex: 1, maxWidth: READABLE_MAX_WIDTH }}
        >
          {raceColumn}
          {readingSections}
        </View>
        <View className="gap-[22px]" style={{ width: RAIL_WIDTH }}>
          {scheduleColumn}
        </View>
      </ScrollView>
    );
  }

  return (
    <ScrollView
      className="flex-1 bg-page"
      contentContainerClassName="gap-[22px] px-4 pb-8 pt-3"
      contentContainerStyle={READABLE_COLUMN}
      showsVerticalScrollIndicator={false}
    >
      {raceColumn}
      {scheduleColumn}
      {readingSections}
    </ScrollView>
  );
}
