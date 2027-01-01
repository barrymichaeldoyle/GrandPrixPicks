import { ordinal } from '@grandprixpicks/shared/counts';
import type { HelmetMood } from '@grandprixpicks/shared/gridArt';
import {
  SESSION_LABELS,
  SESSION_LABELS_SHORT,
} from '@grandprixpicks/shared/sessions';
import type { SessionType } from '@grandprixpicks/shared/sessions';

import { api, type ConvexId } from '../../integrations/convex/api';
import { useQuery } from '../../integrations/convex/query';
import { Text, View } from '../../tw';
import { nightRow } from '../night/classes';
import { PillSwitch } from '../night/PillSwitch';
import { Podium } from '../night/Podium';
import { DefaultPicksLabel } from '../seasonPicks/DefaultPicksLabel';
import { NightTitle } from '../ui/Night';

export type ScoredPick = {
  predictedPosition: number;
  points: number;
  code: string;
  displayName: string;
};

export type RosterEntry = { team?: string | null; nationality?: string | null };

function pickMood(points: number): HelmetMood {
  return points >= 3 ? 'happy' : points > 0 ? 'ok' : 'out';
}

/** What the viewer picked for one finished session, and what it scored. */
export function YourPicks({
  raceId,
  sessions,
  session,
  onSession,
  picks,
  points,
  isDefault,
  roster,
}: {
  raceId: ConvexId<'races'>;
  /** The finished sessions the viewer played, in weekend order. */
  sessions: readonly SessionType[];
  session: SessionType;
  onSession: (session: SessionType) => void;
  picks: readonly ScoredPick[];
  points: number;
  /** The picks were written at the lock from the viewer's default picks. */
  isDefault: boolean;
  roster: ReadonlyMap<string, RosterEntry>;
}) {
  const duels = useQuery(api.h2h.getMyH2HScoreForRace, {
    raceId,
    sessionType: session,
  });
  const inOrder = [1, 2, 3, 4, 5].map((slot) =>
    picks.find((pick) => pick.predictedPosition === slot),
  );

  return (
    <View className="gap-3">
      <SectionHead
        onSession={onSession}
        session={session}
        sessions={sessions}
        title="Your picks"
      />
      {isDefault ? (
        <View className="flex-row">
          <DefaultPicksLabel />
        </View>
      ) : null}
      <View
        accessibilityLabel={inOrder
          .flatMap((pick) =>
            pick
              ? `${ordinal(pick.predictedPosition)}, ${pick.displayName}, ${pick.points} ${pick.points === 1 ? 'point' : 'points'}`
              : [],
          )
          .join('; ')}
        accessible
      >
        <Podium
          drivers={inOrder.map((pick) =>
            pick
              ? {
                  code: pick.code,
                  mood: pickMood(pick.points),
                  points: pick.points,
                  ...roster.get(pick.code),
                }
              : null,
          )}
        />
      </View>
      <View className="flex-row gap-2">
        <Score label="Top 5" points={points} />
        {duels ? <Score label="Team-mates" points={duels.points} /> : null}
      </View>
    </View>
  );
}

function Score({ label, points }: { label: string; points: number }) {
  return (
    <View
      accessibilityLabel={`${label}, ${points} ${points === 1 ? 'point' : 'points'}`}
      accessible
      className={`flex-1 ${nightRow}`}
    >
      <Text className="text-foreground flex-1 text-[17px] font-bold">
        {label}
      </Text>
      <Text
        className="text-foreground text-[25px] font-black"
        maxFontSizeMultiplier={1.2}
      >
        {points}
      </Text>
    </View>
  );
}

/** A yellow heading with the sessions it can show beside it. */
export function SectionHead({
  title,
  sessions,
  session,
  onSession,
}: {
  title: string;
  sessions: readonly SessionType[];
  session: SessionType;
  onSession: (session: SessionType) => void;
}) {
  return (
    <View className="flex-row flex-wrap items-center justify-between gap-x-3 gap-y-2">
      <NightTitle size={30}>{title}</NightTitle>
      {sessions.length > 1 ? (
        <PillSwitch
          accessibilityLabel="Which session"
          onChange={onSession}
          options={sessions.map((type) => ({
            value: type,
            // Four names side by side do not fit a phone.
            label:
              sessions.length > 2
                ? SESSION_LABELS_SHORT[type]
                : SESSION_LABELS[type],
            accessibilityLabel: SESSION_LABELS[type],
          }))}
          value={session}
        />
      ) : null}
    </View>
  );
}
