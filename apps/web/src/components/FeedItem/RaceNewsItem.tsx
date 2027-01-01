import { Link } from '@tanstack/react-router';
import { ChevronDown } from 'lucide-react';
import { useState } from 'react';

import { Fold } from '@/components/Fold';
import { NewsArt } from '@/components/race-weekend/NewsArt';
import {
  StartingGridTable,
  type GridNewsLink,
} from '@/components/StartingGridTable';
import { newsMentionsGridPenalty } from '@/lib/newsGridPenalty';

import { formatRelativeTime } from './helpers';
import type { FeedEvent } from './types';

/** Resolves a grid row's `newsKey` to the card for it elsewhere in the feed. */
export type FeedNewsLink = GridNewsLink;

/**
 * A piece of weekend news that changes a pick.
 *
 * The second authorless card, after `LineupChangeItem`, and it borrows that
 * card's opening for the same reason: every other item in the feed is a
 * player's ("Barry scored 18"), so dropping the avatar row and leading with a
 * label is what tells a reader at a glance that this is the site talking.
 *
 * A card is a headline, the story, and where it came from. It also carried
 * driver badges and a row of REVISIT session chips, and in a feed that is two
 * labelled rows above two sentences: the badges repeated codes the headline had
 * already named, and the chips read "Qualifying, Race" on nearly every item.
 * `NewsArt` draws who the headline is about, which is not always a driver the
 * item is tagged with.
 *
 * `affectsSessions` is still required when publishing — see `docs/race-news.md`
 * — and still drives the write-up page. This surface stops repeating it.
 *
 * One column wide the card folds to headline, time and source until tapped,
 * the same fold the write-up's cards take (`WeekendNewsSection`): a full story
 * is about 220px on a phone, and a weekend's run of them sat between a player
 * and the scored session they came for. The body stays in the HTML.
 */
export function RaceNewsItem({
  event,
  grouped = false,
  newsLink,
  onNoteSelect,
  foldable = false,
}: {
  event: FeedEvent;
  /**
   * Whether the body may fold behind the headline on a phone. Off for a grid
   * card and for a card a grid row links to, which `NewsGroup` decides: a link
   * that lands on a closed card lands on nothing.
   */
  foldable?: boolean;
  /**
   * True when a `NewsGroup` already carries the label and the scoring link for
   * the whole run. Two consecutive news cards each repeated the eyebrow, the
   * chips and the same policy link, which is three identical things stacked and
   * the reason the feed read as a wall.
   */
  grouped?: boolean;
  /**
   * Resolves a grid row's `newsKey` to the card for it, from every event
   * currently loaded in the feed, not just this run. See `FeedContent`.
   */
  newsLink?: FeedNewsLink;
  /** Smooth-scrolls to a linked card and focuses its source link. */
  onNoteSelect?: (newsKey: string) => void;
}) {
  const hasGrid = (event.newsStartingGrid?.length ?? 0) > 0;
  const collapsible = foldable && !hasGrid;
  const [open, setOpen] = useState(false);

  return (
    <div className="flow-root p-3 sm:p-4">
      {hasGrid ? null : (
        <span className="float-left mr-3 mb-1 sm:mr-4">
          <NewsArt
            headline={event.newsHeadline ?? ''}
            drivers={event.newsSubjectDrivers ?? event.newsDrivers ?? []}
          />
        </span>
      )}

      {/* Full-width headline so it wraps consistently with the body copy.
          One column wide it is the toggle. Rendered twice, a button under `sm`
          and plain text from it, because `aria-expanded` on a button that no
          longer toggles anything would tell a desktop screen reader the open
          story is closed. Only one is displayed, so only one is read. */}
      <p className="text-lg leading-tight font-black tracking-tight">
        {collapsible ? (
          // `flow-root` takes the room left beside the picture. A full-width
          // button on its own does not fit there and drops below it.
          <span className="flow-root sm:hidden">
            <button
              type="button"
              aria-expanded={open}
              onClick={() => setOpen((current) => !current)}
              className="flex w-full items-start justify-between gap-3 text-left"
            >
              <span>{event.newsHeadline}</span>
              <ChevronDown
                className={`mt-0.5 size-5 shrink-0 transition-transform ${
                  open ? 'rotate-180' : ''
                }`}
                aria-hidden
              />
            </button>
          </span>
        ) : null}
        <span className={collapsible ? 'max-sm:hidden' : undefined}>
          {event.newsHeadline}
        </span>
      </p>

      <Fold open={!collapsible || open} closedClassName="max-sm:hidden">
        {event.newsBody ? (
          <p className="pt-2 text-text-soft">{event.newsBody}</p>
        ) : null}

        {/* Two columns, no names, from the smallest screen: compact enough to
            show the whole field without a disclosure, which is what used to
            push the sessions either side of it off the screen. */}
        {hasGrid ? (
          <StartingGridTable
            entries={event.newsStartingGrid!}
            compact
            newsLink={newsLink}
            onNoteSelect={onNoteSelect}
          />
        ) : null}
      </Fold>

      <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-text-muted">
        <span suppressHydrationWarning>
          {formatRelativeTime(event.createdAt)}
        </span>
        {event.newsSourceUrl && event.newsSourceName ? (
          // Attribution rather than decoration: the card states something as
          // fact, so where it came from travels with it, the same standard the
          // write-up pages hold.
          <a
            href={event.newsSourceUrl}
            target="_blank"
            rel="noreferrer"
            // Where a grid row's note lands a reader: the point of jumping
            // here is to read the source, not just to see the card.
            data-feed-news-source
            className="gpp-touch-target night-link"
          >
            {event.newsSourceName}
          </a>
        ) : null}

        {/* What these picks are scored against, which is the half readers get
            wrong about a grid penalty. It moves a start, it does not rewrite a
            classification. Only when this card is itself a penalty. Grouped,
            `NewsGroup` says it once for the whole run instead. */}
        {grouped || !newsMentionsGridPenalty(event) ? null : (
          <Link
            to="/results-policy"
            hash="sessions-heading"
            className="night-link whitespace-nowrap"
          >
            How these are scored
          </Link>
        )}
      </p>
    </div>
  );
}
