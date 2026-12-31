import { api } from '@convex-generated/api';
import { useState } from 'react';
import { Button } from '@/components/Button/Button';
import { RaceVideoLink } from '@/components/RaceVideoLink';
import { useQuery } from '@/integrations/convex/query';
import { PracticeClassificationDialog } from '@/components/PracticeClassificationDialog';
import { CompactPracticeRow } from '@/components/PracticeResultsCard';
import { PRACTICE_SESSION_LABELS } from '@/lib/practiceSessions';
import type { FeedEvent } from './types';

export function PracticePublishedItem({ event }: { event: FeedEvent }) {
  const [open, setOpen] = useState(false);
  const results = useQuery(
    api.practiceResults.getPracticeResultsForRace,
    event.raceId ? { raceId: event.raceId } : 'skip',
  );
  const result = results?.find(
    (item) => item.sessionType === event.practiceSessionType,
  );
  return (
    <section
      aria-label={`${event.raceName} ${event.practiceSessionType ? PRACTICE_SESSION_LABELS[event.practiceSessionType] : 'Practice'} results`}
    >
      <h3 className="pb-3 text-lg leading-tight font-black">
        {event.raceName} ·{' '}
        {event.practiceSessionType
          ? PRACTICE_SESSION_LABELS[event.practiceSessionType]
          : 'Practice'}{' '}
        results
      </h3>
      {result ? (
        <>
          <RaceVideoLink
            videoId={result.highlightsVideoId}
            kind={result.sessionType}
            raceSlug={event.raceSlug}
          />
          <ol>
            {result.entries.slice(0, 6).map((entry) => (
              <li key={entry.driverNumber}>
                <CompactPracticeRow entry={entry} size="md" />
              </li>
            ))}
          </ol>
          <Button
            size="sm"
            variant="secondary"
            aria-haspopup="dialog"
            onClick={() => setOpen(true)}
            className="mt-3"
          >
            View full results
          </Button>
          <PracticeClassificationDialog
            open={open}
            onClose={() => setOpen(false)}
            results={results ?? []}
            initialSession={result.sessionType}
            raceName={event.raceName}
            raceSlug={event.raceSlug}
          />
        </>
      ) : (
        <p className="text-text-muted">
          {results === undefined
            ? 'Loading practice results…'
            : 'Practice results are unavailable.'}
        </p>
      )}
    </section>
  );
}
