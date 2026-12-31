import { api } from '../../integrations/convex/api';
import { useQuery } from '../../integrations/convex/query';
import { NewsRun, RaceNewsCard } from '../feed/NewsGroupCard';
import { ReadingTitle } from './ReadingTitle';

/**
 * The weekend's news on its race page: the write-up's own stories, open on the
 * reading side of the kerb rather than in a panel. Nothing until there is some.
 */
export function RaceNews({
  raceName,
  raceSlug,
}: {
  raceName: string;
  raceSlug: string;
}) {
  const items = useQuery(api.raceNews.list, { raceSlug })?.items ?? [];
  if (items.length === 0) {
    return null;
  }
  return (
    <NewsRun
      bare
      entries={items.map((item) => {
        const story = { ...item, id: item.key, raceName };
        return {
          id: item.key,
          story,
          render: (foldable) => (
            <RaceNewsCard bare foldable={foldable} grouped story={story} />
          ),
        };
      })}
      heading={<ReadingTitle>News</ReadingTitle>}
    />
  );
}
