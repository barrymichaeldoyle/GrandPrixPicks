import { useRef } from 'react';

import { CodePlate } from '@/components/night/CodePlate';
import { DriverHelmet } from '@/components/night/DriverHelmet';
import { ScoringPolicyNote } from '@/components/ScoringPolicyNote';
import {
  GridRowNote,
  isPitLaneStart,
  type GridNewsLink,
  type StartingGridEntry,
} from '@/components/StartingGridTable';

import { newsListMentionsGridPenalty } from '@/lib/newsGridPenalty';

import type { NewsItem } from './newsItem';
import { newsAnchor } from './newsItem';
import { NewsDate, NewsSourceLink } from './NewsSource';
import { useNewsTarget } from './useNewsTarget';

/**
 * The confirmed grid, from the news story that announced it: two staggered
 * lines on the track, full width. Sits outside the news list because the grid
 * is what somebody came for, and never folds.
 */
export function WeekendStartingGrid({
  items,
}: {
  /** All the weekend's news: a penalty note links to its own story. */
  items: readonly NewsItem[];
}) {
  const ref = useRef<HTMLDivElement>(null);
  useNewsTarget(ref);
  const grids = items.filter((item) => item.startingGrid?.length);
  if (grids.length === 0) {
    return null;
  }
  // A story taken down after the grid went out leaves its note as plain text.
  const byKey = new Map(items.map((item) => [item.key, item]));
  function newsLink(newsKey: string) {
    const target = byKey.get(newsKey);
    return target
      ? { href: `#${newsAnchor(target.key)}`, headline: target.headline }
      : undefined;
  }
  return (
    <div ref={ref} className="space-y-10">
      {grids.map((item) => {
        const isSprint =
          item.affectsSessions.length === 1 &&
          item.affectsSessions[0] === 'sprint';
        const title = isSprint ? 'Sprint grid' : 'Starting grid';
        return (
          <article key={item.key} id={newsAnchor(item.key)}>
            <h2 className="night-title mx-auto max-w-(--page-max) px-4 text-4xl md:text-5xl">
              {title}
            </h2>
            <StaggeredGrid entries={item.startingGrid ?? []} label={title} />
            <div className="mx-auto max-w-(--page-max) px-4">
              <GridNotes
                entries={item.startingGrid ?? []}
                newsLink={newsLink}
              />
              <h3 className="mt-4 text-lg leading-snug font-extrabold">
                {item.headline}
              </h3>
              <p className="gpp-reading-copy mt-1 max-w-[68ch] text-text-soft">
                {item.body}
              </p>
              <p className="mt-2 text-sm text-text-muted">
                <NewsSourceLink item={item} />
                {item.sourcePublishedAt ? ', ' : null}
                <NewsDate at={item.sourcePublishedAt} />
              </p>
            </div>
          </article>
        );
      })}
      {/* The news list carries this note, unless the grid is the only story. */}
      {grids.length === items.length &&
      newsListMentionsGridPenalty([...items]) ? (
        <ScoringPolicyNote className="mx-auto max-w-(--page-max) px-4 text-sm text-text-muted" />
      ) : null}
    </div>
  );
}

function StaggeredGrid({
  entries,
  label,
}: {
  entries: readonly StartingGridEntry[];
  label: string;
}) {
  return (
    <div
      role="region"
      aria-label={label}
      // Scrolls sideways on a phone, so a keyboard has to be able to reach it.
      tabIndex={0}
      className="mt-4 [scrollbar-width:none] overflow-x-auto border-y-4 border-ink bg-row-hover px-4 py-5 md:py-6"
    >
      <ol className="mx-auto flex w-max pr-7 md:pr-8">
        {entries.map((entry) => (
          <li
            key={entry.code}
            className="group relative h-50 w-[2.9375rem] md:h-54 md:w-[3.1875rem]"
          >
            <span className="absolute top-0 left-0 block w-19 group-even:top-26 md:w-21 md:group-even:top-28">
              {/* The painted box each car stops in: open at the back. */}
              <span
                aria-hidden
                className="absolute -inset-x-0.5 top-1.5 -bottom-1.5 -left-1.5 border-4 border-r-0 border-[rgb(var(--text-rgb))] opacity-45"
              />
              <span className="absolute top-3 left-0.5 text-[0.9375rem] leading-none font-black">
                {isPitLaneStart(entry.note) ? 'PL' : entry.position}
              </span>
              <span className="relative mr-0.5 -mb-2 ml-auto block w-12.5 md:w-14.5">
                <DriverHelmet
                  code={entry.code}
                  team={entry.team}
                  mood={entry.position === 1 ? 'happy' : 'ok'}
                  blink={false}
                />
              </span>
              <CodePlate
                code={entry.code}
                team={entry.team}
                className="relative w-full"
              />
              <span className="sr-only">{entry.displayName}</span>
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}

function GridNotes({
  entries,
  newsLink,
}: {
  entries: readonly StartingGridEntry[];
  newsLink: GridNewsLink;
}) {
  const noted = entries.filter((entry) => entry.note);
  if (noted.length === 0) {
    return null;
  }
  return (
    <ul className="mt-4 flex flex-wrap gap-x-5 gap-y-2">
      {noted.map((entry) => (
        <li key={entry.code} className="flex items-center gap-2 text-sm">
          <CodePlate code={entry.code} team={entry.team} size="sm" />
          <GridRowNote
            entry={entry}
            newsLink={newsLink}
            className="font-bold"
          />
        </li>
      ))}
    </ul>
  );
}
