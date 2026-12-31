import { PRACTICE_SESSION_LABELS } from '@grandprixpicks/shared/practice';
import { useState } from 'react';

import { api } from '../../integrations/convex/api';
import { useQuery } from '../../integrations/convex/query';
import { Pressable, Text, View } from '../../tw';
import { CompactPracticeRow } from '../races/CompactPracticeRow';
import { PracticeResultsSheet } from '../races/practice-results-sheet';
import { feedPanel, FeedPanelTitle } from './FeedPanel';
import { formatRelativeTime } from './helpers';
import type { FeedEvent } from './types';

/** Web shows the classification's scoring-relevant top; the sheet has the rest. */
const COLLAPSED_ROWS = 6;

export function PracticePublishedCard({ event }: { event: FeedEvent }) {
  const [open, setOpen] = useState(false);
  const results = useQuery(
    api.practiceResults.getPracticeResultsForRace,
    event.raceId ? { raceId: event.raceId } : 'skip',
  );
  const result = results?.find(
    (item) => item.sessionType === event.practiceSessionType,
  );
  const sessionLabel = event.practiceSessionType
    ? PRACTICE_SESSION_LABELS[event.practiceSessionType]
    : 'Practice';

  return (
    <View className={feedPanel}>
      <FeedPanelTitle
        note={formatRelativeTime(event.createdAt)}
        raceSlug={event.raceSlug}
        title={sessionLabel}
      />
      {result ? (
        <>
          <View className="px-3 pb-1.5">
            {result.entries.slice(0, COLLAPSED_ROWS).map((entry) => (
              <CompactPracticeRow entry={entry} key={entry.driverNumber} />
            ))}
          </View>
          <Pressable
            accessibilityRole="button"
            className="min-h-[52px] items-center justify-center border-t-[3px] border-ink active:bg-row-hover"
            onPress={() => setOpen(true)}
          >
            <Text className="text-foreground text-[16px] font-black">
              Full results
            </Text>
          </Pressable>
          {event.raceId ? (
            <PracticeResultsSheet
              initialSession={result.sessionType}
              onClose={() => setOpen(false)}
              raceId={event.raceId}
              raceName={event.raceName}
              raceSlug={event.raceSlug ?? ''}
              visible={open}
            />
          ) : null}
        </>
      ) : (
        <Text className="text-muted px-3 pb-3 text-[15px]">
          {results === undefined ? 'Loading…' : 'Results are unavailable.'}
        </Text>
      )}
    </View>
  );
}
