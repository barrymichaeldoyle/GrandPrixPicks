import type { SessionType } from '@grandprixpicks/shared/sessions';
import { withoutDefaultSessions } from '@grandprixpicks/shared/ownPicks';
import { useConvexConnectionState, useMutation } from 'convex/react';
import { useRef, useState } from 'react';

import { api, type ConvexId } from '../../integrations/convex/api';
import { useQuery } from '../../integrations/convex/query';
import { OfflineSaveError } from '../../lib/userFacingError';
import { useNowAtBoundaries } from '../../lib/useNow';
import { useToast } from '../../providers/ToastProvider';
import { nightRow } from '../../components/night/classes';
import { NightButton } from '../../components/night/NightButton';
import { NightTitle } from '../../components/ui/Night';
import { Text, View } from '../../tw';
import { H2HEditor, toTopFivePositions } from './H2HSection';
import { PickEditorModal, PicksDone } from './PicksStates';
import { Top5Editor } from './Top5Section';
import {
  podiumDrivers,
  type DriverDoc,
  type DriverId,
  type RaceDoc,
  type SessionCapability,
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
    <View className="gap-2">
      <NightTitle compact>Family picks</NightTitle>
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
  const [editor, setEditor] = useState<'top5' | 'h2h' | 'done' | null>(null);
  const [dragging, setDragging] = useState(false);
  const continueToH2HRef = useRef(false);
  const cardCompleteRef = useRef(false);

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
    continueToH2HRef.current = !savedH2H && matchups.length > 0;
    if (savedTop5) {
      celebratePicks();
    } else {
      cardCompleteRef.current = !continueToH2HRef.current;
    }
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
    if (savedH2H || doneDrivers.length === 0) {
      celebratePicks();
    } else {
      cardCompleteRef.current = true;
    }
  }

  const doneDrivers = podiumDrivers(savedTop5, drivers);

  /** An editor closing itself after a save. */
  function finishEditor() {
    if (cardCompleteRef.current) {
      cardCompleteRef.current = false;
      setEditor('done');
      return;
    }
    if (continueToH2HRef.current) {
      continueToH2HRef.current = false;
      setEditor('h2h');
      return;
    }
    setEditor(null);
  }

  return (
    <View className={nightRow}>
      <View className="min-w-0 flex-1">
        <Text
          className="text-foreground text-[18px] leading-[22px] font-black"
          numberOfLines={1}
        >
          {player.nickname}
        </Text>
        <Text className="text-muted text-[14px] leading-[18px]">{status}</Text>
      </View>
      {openSession ? (
        <NightButton
          accessibilityLabel={`${savedTop5 ? 'Edit' : 'Pick'} for ${player.nickname}`}
          label={savedTop5 ? 'Edit' : 'Pick'}
          onPress={() => setEditor('top5')}
          size="sm"
          tone={savedTop5 ? 'cream' : 'yellow'}
        />
      ) : null}

      {editor !== null && openSession ? (
        <PickEditorModal
          celebrate={editor === 'done'}
          onClose={() => setEditor(null)}
          scrollEnabled={!dragging}
          {...(editor === 'done'
            ? {}
            : {
                title: editor === 'top5' ? 'Top 5' : 'Who wins?',
                subtitle: `For ${player.nickname}`,
              })}
        >
          {editor === 'top5' ? (
            <Top5Editor
              cascadeMode
              draftScope={`player:${player._id}`}
              drivers={drivers}
              existingPicks={savedTop5 ?? []}
              onCancel={finishEditor}
              onDraggingChange={setDragging}
              onSubmit={saveTop5}
              race={race}
              selectedLockAt={openSession.lockAt ?? undefined}
              selectedSession={session}
              sessionIsLocked={false}
            />
          ) : editor === 'h2h' ? (
            <H2HEditor
              cascadeMode
              draftScope={`player:${player._id}`}
              existingPicks={savedH2H ?? {}}
              matchups={matchups}
              onCancel={finishEditor}
              onSubmit={saveH2H}
              race={race}
              selectedSession={session}
              sessionIsLocked={false}
              topFivePositions={toTopFivePositions(savedTop5 ?? [])}
            />
          ) : (
            <PicksDone
              drivers={doneDrivers}
              onDone={() => setEditor(null)}
              title={`${player.nickname} is in!`}
            />
          )}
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
