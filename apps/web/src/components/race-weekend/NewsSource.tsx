import { utcDateAttribute } from '@/lib/date';

import type { NewsItem } from './newsItem';

/** The source's own date. UTC, so cached HTML reads the same for everybody. */
export function NewsDate({ at }: { at: number | undefined }) {
  return at ? (
    <time dateTime={utcDateAttribute(at)} className="whitespace-nowrap">
      {new Intl.DateTimeFormat('en-GB', {
        day: 'numeric',
        month: 'short',
        timeZone: 'UTC',
      }).format(at)}
    </time>
  ) : null;
}

export function NewsSourceLink({
  item,
}: {
  item: Pick<NewsItem, 'sourceName' | 'sourceUrl'>;
}) {
  return (
    <a
      href={item.sourceUrl}
      target="_blank"
      rel="noreferrer"
      className="gpp-touch-target night-link"
    >
      {item.sourceName}
      <span className="sr-only"> (opens in a new tab)</span>
    </a>
  );
}
