import { ChevronDown } from 'lucide-react';
import { useState } from 'react';

import type { FeedEvent } from './FeedItem/types';
import { ScorePublishedItem } from './FeedItem/ScorePublishedItem';
import { Button } from './Button/Button';
import { RaceFlag } from './RaceFlag';
import { getCountryCodeForRace } from '@/lib/raceCountries';
import {
  groupProfileResults,
  type ProfileWeekendResults,
} from '@/lib/profileResults';

function WeekendResults({ weekend }: { weekend: ProfileWeekendResults }) {
  const [expanded, setExpanded] = useState(false);
  const countryCode = weekend.raceSlug
    ? getCountryCodeForRace({ slug: weekend.raceSlug })
    : undefined;
  return (
    <details
      className="group"
      onToggle={(event) => setExpanded(event.currentTarget.open)}
    >
      <summary className="flex min-h-16 cursor-pointer list-none items-center gap-3 px-4 py-2.5 hover:bg-row-hover [&::-webkit-details-marker]:hidden">
        {countryCode && <RaceFlag countryCode={countryCode} size="md" />}
        <span className="min-w-0 flex-1">
          <span className="block truncate font-bold text-text">
            {weekend.raceName}
          </span>
        </span>
        <span className="shrink-0 text-2xl leading-none font-black text-text tabular-nums">
          {weekend.combinedPoints}
          <span className="sr-only"> points</span>
        </span>
        <ChevronDown
          size={20}
          strokeWidth={3}
          className="shrink-0 text-text-muted group-open:rotate-180"
          aria-hidden="true"
        />
      </summary>
      {expanded && (
        <div className="space-y-6 border-t border-ink bg-panel-deep px-4 py-5">
          {weekend.events.map((event) => (
            <section key={event._id}>
              <ScorePublishedItem event={event} hideIdentity />
            </section>
          ))}
        </div>
      )}
    </details>
  );
}

export function ProfileResultHistory({ events }: { events: FeedEvent[] }) {
  const [visibleCount, setVisibleCount] = useState(3);
  const weekends = groupProfileResults(events);
  return (
    <div>
      <div className="night-panel divide-y divide-border divide-ink overflow-hidden">
        {weekends.slice(0, visibleCount).map((weekend) => (
          <WeekendResults key={weekend.key} weekend={weekend} />
        ))}
      </div>
      {visibleCount < weekends.length && (
        <Button
          variant="secondary"
          size="md"
          className="mt-4"
          onClick={() => setVisibleCount((count) => count + 3)}
        >
          Older weekends
        </Button>
      )}
    </div>
  );
}
