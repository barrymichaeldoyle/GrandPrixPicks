import type { SessionType } from '@grandprixpicks/shared/sessions';
import { withoutDefaultSessions } from '@grandprixpicks/shared/ownPicks';
import { useConvexConnectionState, useMutation } from 'convex/react';
import { useRef, useState } from 'react';

import { api, type ConvexId } from '../../integrations/convex/api';
import { useQuery } from '../../integrations/convex/query';
import { OfflineSaveError } from '../../lib/userFacingError';
import { useNowAtBoundaries } from '../../lib/useNow';
import { useToast } from '../../providers/ToastProvider';
import { Pressable, Text, View } from '../../tw';
import { H2HEditor, toTopFivePositions } from './H2HSection';
import { PickEditorModal } from './PicksStates';
import { Top5Editor } from './Top5Section';
import type {
  DriverDoc,
  DriverId,
  RaceDoc,
  SessionCapability,
} from './picksShared';

type FamilyPlayer = { _id: ConvexId<'users'>; nickname: string };
type Matchups = NonNullable<
  ReturnType<typeof useQuery<typeof api.h2h.getMatchupsForSeason>>
>;

/**
 * Picks for the signed-in player's family players, under their own weekend
 * card. Web's `DashboardFamilyPicks`, with its copy. Family players are added
 * and managed on web (`docs/family-players.md`); this only picks for them.
 *
 * A family player's picks always cascade to every session still open.
 */
export function FamilyPicks({
  race,
  capabilities,
}: {
  race: RaceDoc;
  capabilities: SessionCapability[];
}) {
  const players = useQuery(api.familyPlayers.myFamilyPlayers, {});
  const drivers = useQuery(api.drivers.listDrivers, {
    round: race.round,
    season: race.season,
    includeNotRacing: true,
  });
  const matchups = useQuery(api.h2h.getMatchupsForSeason, {
    round: race.round,
    season: race.season,
  });
  const now = useNowAtBoundaries(capabilities.map((c) => c.lockAt));

  if (!players || players.length === 0 || !drivers || !matchups) {
    return null;
  }

  const openSession = capabilities.find(
    (c) => !c.isLocked && (c.lockAt === null || c.lockAt > now),
  );

  return (
    <View className="border-b border-border bg-surface">
      <Text
        accessibilityRole="header"
        className="px-4 pt-4 pb-1 text-xs font-medium text-accent"
      >
        Family picks
      </Text>
      {players.map((player) => (
        <FamilyPlayerRow
          key={player._id}
          drivers={drivers}
          matchups={matchups}
          openSession={openSession}
          player={player}
          race={race}
        />
      ))}
    </View>
  );
}

function FamilyPlayerRow({
  player,
  race,
  drivers,
  matchups,
  openSession,
}: {
  player: FamilyPlayer;
  race: RaceDoc;
  drivers: DriverDoc[];
  matchups: Matchups;
  openSession: SessionCapability | undefined;
}) {
  const predictions = useQuery(api.predictions.myWeekendPredictions, {
    raceId: race._id,
    playerId: player._id,
  });
  const h2h = useQuery(api.h2h.myH2HPredictionsForRace, {
    raceId: race._id,
    playerId: player._id,
  });
  const submitPrediction = useMutation(api.predictions.submitPrediction);
  const submitH2H = useMutation(api.h2h.submitH2HPredictions);
  const { isWebSocketConnected } = useConvexConnectionState();
  const { celebratePicks } = useToast();
  const [editor, setEditor] = useState<'top5' | 'h2h' | null>(null);
  const [dragging, setDragging] = useState(false);
  const continueToH2HRef = useRef(false);

  if (predictions === undefined || h2h === undefined) {
    return null;
  }

  const savedTop5 = firstPicks(
    withoutDefaultSessions(
      predictions?.predictions,
      predictions?.defaultSessions ?? [],
    ),
    (picks) => picks.length === 5,
  );
  const savedH2H = firstPicks(
    h2h ?? {},
    (picks) => Object.keys(picks).length > 0,
  );
  const status = savedTop5
    ? savedH2H
      ? 'Top 5 and team-mate picks saved'
      : 'Top 5 saved'
    : 'No picks yet';
  const session: SessionType = openSession?.sessionType ?? 'race';

  async function saveTop5(picks: string[]) {
    if (!isWebSocketConnected) {
      throw new OfflineSaveError();
    }
    await submitPrediction({
      raceId: race._id,
      picks: picks as DriverId[],
      playerId: player._id,
    });
    celebratePicks();
    continueToH2HRef.current = !savedH2H && matchups.length > 0;
  }

  async function saveH2H(picks: Record<string, string>) {
    if (!isWebSocketConnected) {
      throw new OfflineSaveError();
    }
    await submitH2H({
      raceId: race._id,
      picks: matchups.map((m) => ({
        matchupId: m._id,
        predictedWinnerId: picks[m._id] as DriverId,
      })),
      playerId: player._id,
    });
    celebratePicks();
  }

  /** The Top 5 editor closing itself after a save, or the player's Close. */
  function finishTop5() {
    if (continueToH2HRef.current) {
      continueToH2HRef.current = false;
      setEditor('h2h');
      return;
    }
    setEditor(null);
  }

  return (
    <View className="flex-row items-center justify-between gap-3 px-4 py-3">
      <View className="min-w-0 flex-1">
        <Text className="text-foreground font-medium" numberOfLines={1}>
          {player.nickname}
        </Text>
        <Text className="text-muted text-sm">{status}</Text>
      </View>
      {openSession ? (
        <Pressable
          accessibilityLabel={`${savedTop5 ? 'Edit' : 'Pick'} for ${player.nickname}`}
          accessibilityRole="button"
          className={`min-h-11 items-center justify-center rounded-sm px-4 ${
            savedTop5
              ? 'border border-border active:bg-surface-elevated'
              : 'bg-accent active:bg-accent-press'
          }`}
          onPress={() => setEditor('top5')}
        >
          <Text
            className={`text-sm font-semibold ${
              savedTop5 ? 'text-foreground' : 'text-text-on-accent'
            }`}
          >
            {savedTop5 ? 'Edit' : 'Pick'}
          </Text>
        </Pressable>
      ) : null}

      {editor === 'top5' && openSession ? (
        <PickEditorModal
          scrollEnabled={!dragging}
          title={`Top 5 for ${player.nickname}`}
          onClose={() => setEditor(null)}
        >
          <Top5Editor
            cascadeMode
            draftScope={`player:${player._id}`}
            drivers={drivers}
            existingPicks={savedTop5 ?? []}
            onCancel={finishTop5}
            onDraggingChange={setDragging}
            onSubmit={saveTop5}
            race={race}
            selectedLockAt={openSession.lockAt ?? undefined}
            selectedSession={session}
            sessionIsLocked={false}
          />
        </PickEditorModal>
      ) : null}
      {editor === 'h2h' && openSession ? (
        <PickEditorModal
          title={`Team-mate picks for ${player.nickname}`}
          onClose={() => setEditor(null)}
        >
          <H2HEditor
            cascadeMode
            draftScope={`player:${player._id}`}
            existingPicks={savedH2H ?? {}}
            matchups={matchups}
            onCancel={() => setEditor(null)}
            onSubmit={saveH2H}
            race={race}
            selectedSession={session}
            sessionIsLocked={false}
            topFivePositions={toTopFivePositions(savedTop5 ?? [])}
          />
        </PickEditorModal>
      ) : null}
    </View>
  );
}

function firstPicks<T>(
  bySession: Partial<Record<string, T | null>>,
  isComplete: (picks: T) => boolean,
): T | null {
  for (const picks of Object.values(bySession)) {
    if (picks && isComplete(picks)) {
      return picks;
    }
  }
  return null;
}
