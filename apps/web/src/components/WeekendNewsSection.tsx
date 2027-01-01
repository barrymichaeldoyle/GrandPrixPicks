import { ChevronDown } from 'lucide-react';
import { useLayoutEffect, useRef, useState } from 'react';

import { Button } from '@/components/Button/Button';
import { Fold } from '@/components/Fold';
import { NewsArt, type NewsDriver } from '@/components/race-weekend/NewsArt';
import { newsAnchor, type NewsItem } from '@/components/race-weekend/newsItem';
import { NewsDate, NewsSourceLink } from '@/components/race-weekend/NewsSource';
import { useNewsTarget } from '@/components/race-weekend/useNewsTarget';
import { RaceWriteupStoreCard } from '@/components/race-writeups/RaceWriteupStoreLink';
import { READING_HEADING } from '@/components/reading/readingClasses';
import { ScoringPolicyNote } from '@/components/ScoringPolicyNote';
import { WriteUpNewsPhoto } from '@/components/WriteUpNewsPhoto';
import { animateHeight } from '@/lib/animateHeight';
import { newsListMentionsGridPenalty } from '@/lib/newsGridPenalty';

/** The newest stories shown before the rest go behind one button. */
const LEAD_ITEMS = 6;

/**
 * The weekend's news, read from `raceNews`: a picture of who each story is
 * about, the headline, where it came from and when. A tap opens the story. The
 * starting grid is drawn by `WeekendStartingGrid`, not here.
 *
 * Closed and folded stories are hidden, never left out: every one is in the
 * server HTML. See `docs/race-news.md`.
 */
export function WeekendNewsSection({
  items,
  drivers = [],
  storePage,
  heading = 'News',
  showStoreCard = true,
}: {
  items: readonly NewsItem[];
  /** The grid, to work out who a headline is about. */
  drivers?: readonly NewsDriver[];
  heading?: string;
  showStoreCard?: boolean;
  /** The race's slug, for race merch in the store card. */
  storePage?: string;
}) {
  const ref = useRef<HTMLElement>(null);
  const targetId = useNewsTarget(ref);
  const [showAll, setShowAll] = useState(false);
  const restRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (showAll && restRef.current) {
      animateHeight(restRef.current, true);
    }
  }, [showAll]);
  const stories = items.filter((item) => !item.startingGrid?.length);

  if (stories.length === 0) {
    return null;
  }

  // A story the grid links to stays in the lead: a link into a closed list
  // lands the reader on nothing.
  const linkedFromGrid = new Set(
    items.flatMap(
      (item) => item.startingGrid?.flatMap((row) => row.newsKey ?? []) ?? [],
    ),
  );
  const lead = stories.filter(
    (item, index) => index < LEAD_ITEMS || linkedFromGrid.has(item.key),
  );
  const rest = stories.filter((item) => !lead.includes(item));
  const restOpen =
    showAll || rest.some((item) => newsAnchor(item.key) === targetId);

  function renderStories(list: readonly NewsItem[]) {
    return list.map((item) => (
      <NewsStory
        key={item.key}
        item={item}
        drivers={drivers}
        isTarget={targetId === newsAnchor(item.key)}
      />
    ));
  }

  return (
    <section ref={ref} aria-labelledby="weekend-news">
      <h2 id="weekend-news" className={`${READING_HEADING} md:text-5xl`}>
        {heading}
      </h2>
      <div className="mt-2 grid items-start md:grid-cols-2 md:gap-x-14 [&>article:first-child]:border-t-0 md:[&>article:nth-child(2)]:border-t-0">
        {renderStories(lead)}
      </div>
      {rest.length > 0 ? (
        <>
          <div
            ref={restRef}
            hidden={!restOpen}
            className="grid items-start md:grid-cols-2 md:gap-x-14"
          >
            {renderStories(rest)}
          </div>
          {restOpen ? null : (
            <Button
              variant="secondary"
              className="mx-auto mt-3 flex"
              onClick={() => setShowAll(true)}
            >
              {rest.length} more
            </Button>
          )}
        </>
      ) : null}
      {newsListMentionsGridPenalty([...items]) ? (
        <ScoringPolicyNote className="mt-5 text-sm text-text-muted" />
      ) : null}
      {showStoreCard ? (
        <div className="mt-8">
          <RaceWriteupStoreCard wide storePage={storePage} />
        </div>
      ) : null}
    </section>
  );
}

function NewsStory({
  item,
  drivers,
  isTarget,
}: {
  item: NewsItem;
  drivers: readonly NewsDriver[];
  /** The story the URL points at. It opens. */
  isTarget: boolean;
}) {
  // Null until the reader presses it, so a link can open it and they can still
  // close it.
  const [pressed, setPressed] = useState<boolean | null>(null);
  const open = pressed ?? isTarget;
  const anchor = newsAnchor(item.key);
  return (
    <article
      id={anchor}
      data-hash-target={isTarget ? '' : undefined}
      className="scroll-mt-32 border-t border-rd-rule"
    >
      <div className="relative flex items-center gap-3.5 py-3.5 md:gap-4">
        <NewsArt headline={item.headline} drivers={drivers} />
        <div className="min-w-0 flex-1">
          <h3 className="text-[1.1875rem] leading-snug font-extrabold tracking-tight text-pretty md:text-[1.375rem]">
            {/* The button is only the words, and stretches over the picture. */}
            <button
              type="button"
              aria-expanded={open}
              aria-controls={`${anchor}-story`}
              onClick={() => setPressed(!open)}
              className="text-left after:absolute after:inset-0"
            >
              {item.headline}
            </button>
          </h3>
          <p className="mt-1.5 text-[0.9375rem] leading-tight text-rd-soft">
            {item.sourceName}
            {item.sourcePublishedAt ? ', ' : null}
            <NewsDate at={item.sourcePublishedAt} />
          </p>
        </div>
        <ChevronDown
          className={`size-5 shrink-0 text-rd-soft transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
          strokeWidth={3}
          aria-hidden
        />
      </div>
      <Fold id={`${anchor}-story`} open={open}>
        <div className="max-w-[36em] pb-5 text-lg leading-relaxed text-rd-text">
          <p>{item.body}</p>
          {item.writeUpImage ? (
            <WriteUpNewsPhoto {...item.writeUpImage} />
          ) : null}
          <p className="mt-2.5">
            <NewsSourceLink item={item} />
          </p>
        </div>
      </Fold>
    </article>
  );
}
