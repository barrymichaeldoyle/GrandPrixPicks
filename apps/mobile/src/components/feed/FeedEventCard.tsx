import {
  SESSION_LABELS,
  type SessionType,
} from '@grandprixpicks/shared/sessions';
import { useState } from 'react';

import type { ConvexId } from '../../integrations/convex/api';
import { api } from '../../integrations/convex/api';
import { useQuery } from '../../integrations/convex/query';
import { shortRaceName } from '../../lib/raceNames';
import { Pressable, Text, View } from '../../tw';
import { PlayerHelmet } from '../night/Helmet';
import { NightButton } from '../night/NightButton';
import { FlagImage } from '../ui/FlagImage';
import { feedPanel } from './FeedPanel';
import { formatRelativeTime } from './helpers';
import { NewsGroupCard } from './NewsGroupCard';
import { PracticePublishedCard } from './practice-published-card';
import { H2HPicksDialog } from './H2HPicksDialog';
import { LineupChangeCard } from './lineup-change-card';
import { EmptySlot, PickSlot } from './PickSlot';
import type { FeedEvent } from './types';

export type { FeedEvent } from './types';

const panel = `gap-3 p-3 ${feedPanel}`;

function EventHeader({
  event,
  note,
  points,
}: {
  event: FeedEvent;
  /** What happened, in a few words. Without one it says when. */
  note?: string;
  points?: number;
}) {
  const name = event.displayName ?? event.username ?? 'A player';
  return (
    <View className="flex-row items-center gap-2.5">
      <PlayerHelmet
        player={{
          userId: String(event.userId ?? name),
          helmetColor: event.helmetColor,
          carColor: event.carColor,
          accessory: event.accessory,
        }}
        size={42}
      />
      <View className="min-w-0 flex-1">
        <Text className="text-foreground text-[19px] leading-[23px] font-black">
          {name}
        </Text>
        <Text className="text-muted text-[15px] leading-[19px]">
          {[note, formatRelativeTime(event.createdAt)]
            .filter(Boolean)
            .join(', ')}
        </Text>
      </View>
      {points === undefined ? null : (
        <Text
          accessibilityLabel={`${points} ${points === 1 ? 'point' : 'points'}`}
          className="text-foreground text-[32px] leading-[36px] font-black"
          maxFontSizeMultiplier={1.2}
        >
          {points}
        </Text>
      )}
    </View>
  );
}

/** "Abu Dhabi GP, Race" under the flag of the host. */
function EventRace({ event }: { event: FeedEvent }) {
  const session = event.sessionType
    ? SESSION_LABELS[event.sessionType as keyof typeof SESSION_LABELS]
    : null;
  const race = event.raceName ? shortRaceName(event.raceName) : null;
  return race || session ? (
    <View className="flex-row items-center gap-2">
      {event.raceSlug ? <FlagImage raceSlug={event.raceSlug} /> : null}
      <Text className="text-foreground flex-1 text-[16px] font-bold">
        {[race, session].filter(Boolean).join(', ')}
      </Text>
    </View>
  ) : null;
}

function EventPicks({
  picks,
  scored,
}: {
  picks: FeedEvent['picks'];
  scored: boolean;
}) {
  const inOrder = [...(picks ?? [])].sort(
    (a, b) => a.predictedPosition - b.predictedPosition,
  );
  return (
    <View className="flex-row gap-1.5">
      {Array.from({ length: 5 }, (_, index) => {
        const pick = inOrder[index];
        return pick ? (
          <PickSlot
            code={pick.code}
            displayName={pick.displayName}
            key={pick.predictedPosition}
            points={scored ? pick.points : undefined}
            predictedPosition={pick.predictedPosition}
            team={pick.team}
          />
        ) : (
          <EmptySlot key={`empty-${index}`} />
        );
      })}
    </View>
  );
}

function ScorePublishedCard({ event }: { event: FeedEvent }) {
  const amended = event.type === 'results_amended';
  return (
    <View className={panel}>
      <EventHeader event={event} points={event.points ?? 0} />
      <EventRace event={event} />
      {amended ? (
        <View className="gap-0.5">
          <Text className="text-[15px] font-black text-warning">
            Result changed
            {event.previousPoints !== undefined && event.points !== undefined
              ? `: ${event.previousPoints} to ${event.points} points`
              : ''}
          </Text>
          {event.amendmentNote ? (
            <Text className="text-foreground text-[15px] leading-[21px]">
              {event.amendmentNote}
            </Text>
          ) : null}
        </View>
      ) : null}
      {event.picks && event.picks.length > 0 ? (
        <EventPicks picks={event.picks} scored />
      ) : null}
    </View>
  );
}

function SessionLockedCard({ event }: { event: FeedEvent }) {
  const [h2hOpen, setH2hOpen] = useState(false);
  const sessionType = event.sessionType as SessionType | undefined;
  const canOpenH2h = Boolean(event.userId && event.raceId && sessionType);
  const teamOrder = useQuery(
    api.f1Standings.getConstructorOrder,
    canOpenH2h ? {} : 'skip',
  );

  return (
    <View className={panel}>
      <EventHeader event={event} />
      <EventRace event={event} />
      <EventPicks picks={event.picks} scored={false} />
      {canOpenH2h ? (
        <NightButton
          icon={null}
          label="Team-mates"
          onPress={() => setH2hOpen(true)}
          size="sm"
          tone="dark"
        />
      ) : null}
      {h2hOpen && event.userId && event.raceId && sessionType ? (
        <H2HPicksDialog
          displayName={event.displayName ?? event.username ?? 'A player'}
          onClose={() => setH2hOpen(false)}
          raceId={event.raceId as ConvexId<'races'>}
          sessionType={sessionType}
          teamOrder={teamOrder}
          userId={event.userId as ConvexId<'users'>}
        />
      ) : null}
    </View>
  );
}

export function FeedEventCard({
  event,
  onPress,
}: {
  event: FeedEvent;
  onPress?: () => void;
}) {
  const inner = (() => {
    if (event.type === 'practice_published') {
      return <PracticePublishedCard event={event} />;
    }
    if (event.type === 'score_published' || event.type === 'results_amended') {
      return <ScorePublishedCard event={event} />;
    }
    if (event.type === 'session_locked') {
      return <SessionLockedCard event={event} />;
    }
    if (event.type === 'lineup_change') {
      return <LineupChangeCard event={event} />;
    }
    if (event.type === 'streak_milestone') {
      return (
        <View className={panel}>
          <EventHeader
            event={event}
            note={`${event.streakCount} races in a row`}
          />
        </View>
      );
    }
    if (event.type === 'race_news') {
      return <NewsGroupCard events={[event]} />;
    }
    return null;
  })();

  if (
    !inner ||
    !onPress ||
    event.type === 'race_news' ||
    event.type === 'practice_published' ||
    event.type === 'session_locked'
  ) {
    return inner;
  }
  return (
    <Pressable accessibilityRole="button" onPress={onPress}>
      {inner}
    </Pressable>
  );
}
