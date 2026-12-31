import { feedNewsAnchorId } from '@/lib/feedNewsAnchor';

import type { FeedEvent } from './types';
import { PracticePublishedItem } from './PracticePublishedItem';
import { LineupChangeItem } from './LineupChangeItem';
import { RaceNewsItem, type FeedNewsLink } from './RaceNewsItem';
import { ScorePublishedItem } from './ScorePublishedItem';

export function FeedItem({
  event,
  grouped,
  newsLink,
  onNoteSelect,
  newsFoldable,
}: {
  event: FeedEvent;
  grouped?: boolean;
  /** Forwarded to `RaceNewsItem` for a `race_news` event; see `NewsGroup`. */
  newsLink?: FeedNewsLink;
  onNoteSelect?: (newsKey: string) => void;
  /** Whether a `race_news` card may fold to its headline on a phone. */
  newsFoldable?: boolean;
}) {
  // Defensive fallback for legacy rows and stale cached responses. Neither
  // event is feed content at the query boundary anymore.
  if (event.type === 'streak_milestone' || event.type === 'joined_league') {
    return null;
  }

  return (
    <div
      // The target of a grid row's note elsewhere on the page. Only a
      // `race_news` event with a key can be linked to, so every other event
      // gets no id and cannot collide with one.
      id={
        event.type === 'race_news' && event.newsKey
          ? feedNewsAnchorId(event.newsKey)
          : undefined
      }
      className={
        // A group draws the panel; its items are rows inside it.
        grouped
          ? event.type === 'race_news'
            ? ''
            : 'border-t border-ink p-3 first:border-t-0 sm:p-4'
          : event.type === 'race_news'
            ? 'night-panel overflow-hidden'
            : 'night-panel p-3 sm:p-4'
      }
    >
      {event.type === 'practice_published' ? (
        <PracticePublishedItem event={event} />
      ) : event.type === 'lineup_change' ? (
        <LineupChangeItem event={event} />
      ) : event.type === 'race_news' ? (
        <RaceNewsItem
          event={event}
          grouped={grouped}
          newsLink={newsLink}
          onNoteSelect={onNoteSelect}
          foldable={newsFoldable}
        />
      ) : event.type === 'score_published' ||
        event.type === 'results_amended' ||
        event.type === 'session_locked' ? (
        <ScorePublishedItem event={event} grouped={grouped} />
      ) : null}
    </div>
  );
}
