import { newsRunWeekend } from '@grandprixpicks/shared/feedGroups';
import { ChevronDown } from 'lucide-react';
import type { MouseEvent } from 'react';

import { RaceFlag } from '@/components/RaceFlag';
import { ScoringPolicyNote } from '@/components/ScoringPolicyNote';
import { animateHeight } from '@/lib/animateHeight';
import { newsListMentionsGridPenalty } from '@/lib/newsGridPenalty';
import { getCountryCodeForRace } from '@/lib/raceCountries';

import { FeedItem } from './FeedItem';
import type { FeedNewsLink } from './RaceNewsItem';
import type { FeedEvent } from './types';

/**
 * How many cards of a run show before the rest fold away.
 *
 * The same six the write-up leads with (`WeekendNewsSection`), for the same
 * reason: a live weekend collects fifteen or more items, and in this stream
 * they sit between a player and the scored session they opened the page for.
 * On prod the race result sat under nine full cards, which on a phone is four
 * screens of news before the first score.
 */
const LEAD_ITEMS = 6;

/**
 * Slides the earlier stories instead of letting `<details>` snap. It has to
 * stay open until the slide shut ends, so `data-closing` turns the arrow.
 */
function toggleEarlier(event: MouseEvent<HTMLElement>) {
  const details = event.currentTarget.parentElement;
  const content = event.currentTarget.nextElementSibling;
  if (
    !(details instanceof HTMLDetailsElement) ||
    !(content instanceof HTMLElement)
  ) {
    return;
  }
  event.preventDefault();
  const opening = !details.open || 'closing' in details.dataset;
  if (opening) {
    delete details.dataset.closing;
    details.open = true;
    animateHeight(content, true);
    return;
  }
  details.dataset.closing = '';
  animateHeight(content, false, () => {
    details.open = false;
    delete details.dataset.closing;
  });
}

/**
 * A run of consecutive news and grid-change cards, presented as one block.
 *
 * Two news items in a row each carried a "Weekend news" eyebrow, a REVISIT row
 * and the same link to the scoring policy. Repeated, those stop being labels
 * and become texture: the eye reads a wall rather than two distinct stories.
 *
 * So the things that belong to the run are hoisted here and said once, and the
 * cards keep only what actually differs between them. The scoring line, when
 * the run actually includes a grid penalty, sits at the bottom rather than the
 * top: it explains the caption above it, and a policy link is not what should
 * greet a reader arriving at news.
 *
 * Grouping is by adjacency, not by race. Session groups can key on race and
 * session because every score for a session belongs together wherever it lands,
 * but news is chronological and the feed's order carries meaning: pulling a
 * Friday item up beside a Sunday one to sit under a shared heading would
 * reorder the weekend.
 *
 * The run shows its newest six and folds the rest under "N earlier stories",
 * and on a phone each card folds to its headline until tapped (`RaceNewsItem`).
 * A grid card, and any card a grid row elsewhere on the page links to, stays
 * open and out of the fold: a link into a closed disclosure lands on nothing.
 */
export function NewsGroup({
  events,
  newsLink,
  onNoteSelect,
  pinnedNewsKeys,
}: {
  events: FeedEvent[];
  /** Forwarded to each card's grid table; see `FeedContent`. */
  newsLink?: FeedNewsLink;
  onNoteSelect?: (newsKey: string) => void;
  /**
   * News keys a grid row somewhere on the page links to. Those cards never
   * fold and never go behind "earlier stories". From `FeedContent`, because the
   * grid that links to a card is often in another run (see `feedNewsLink`).
   */
  pinnedNewsKeys?: ReadonlySet<string>;
}) {
  if (events.length === 0) {
    return null;
  }

  const weekend = newsRunWeekend(events);
  const raceName = weekend?.raceName;
  // Same flag the session cards fly, from the same slug. The race name alone is
  // a line of small mono text at the far end of a header row; the flag is what
  // makes the block identifiably Monza's before it is read.
  const raceSlug = weekend?.raceSlug;
  const countryCode = raceSlug
    ? getCountryCodeForRace({ slug: raceSlug })
    : null;

  function isPinned(event: FeedEvent) {
    return (
      event.type === 'race_news' &&
      ((event.newsStartingGrid?.length ?? 0) > 0 ||
        (event.newsKey !== undefined &&
          (pinnedNewsKeys?.has(event.newsKey) ?? false)))
    );
  }

  const lead = events.filter(
    (event, index) => index < LEAD_ITEMS || isPinned(event),
  );
  const earlier = events.filter((event) => !lead.includes(event));

  function cards(items: FeedEvent[]) {
    return (
      <div className="divide-y divide-ink">
        {items.map((event) => (
          <FeedItem
            key={event._id}
            event={event}
            grouped
            newsLink={newsLink}
            onNoteSelect={onNoteSelect}
            newsFoldable={!isPinned(event)}
          />
        ))}
      </div>
    );
  }

  return (
    <section
      className="night-panel overflow-hidden"
      aria-label={raceName ? `Weekend news, ${raceName}` : 'News'}
    >
      <div className="flex items-center gap-3 border-b border-ink px-3 py-3 text-lg leading-tight font-black tracking-tight sm:px-4">
        {countryCode ? <RaceFlag countryCode={countryCode} size="md" /> : null}
        <p>{raceName ? `${raceName} news` : 'News'}</p>
      </div>

      {cards(lead)}

      {/* Native `<details>`, as on the write-up: the folded cards are still in
          the HTML, and in-page search opens it. */}
      {earlier.length > 0 ? (
        <details className="group border-t border-ink">
          <summary
            onClick={toggleEarlier}
            className="gpp-touch-target flex min-h-12 cursor-pointer list-none items-center justify-between gap-2 px-3 py-2 font-bold marker:content-none hover:bg-row-hover sm:px-4 [&::-webkit-details-marker]:hidden"
          >
            {earlier.length} earlier{' '}
            {earlier.length === 1 ? 'story' : 'stories'}
            <ChevronDown
              className="size-4 shrink-0 transition-transform group-[[open]:not([data-closing])]:rotate-180"
              aria-hidden
            />
          </summary>
          <div>
            <div className="border-t border-ink">{cards(earlier)}</div>
          </div>
        </details>
      ) : null}

      {newsListMentionsGridPenalty(events) ? (
        <ScoringPolicyNote className="border-t border-ink px-3 py-3 text-sm text-text-muted sm:px-4" />
      ) : null}
    </section>
  );
}
