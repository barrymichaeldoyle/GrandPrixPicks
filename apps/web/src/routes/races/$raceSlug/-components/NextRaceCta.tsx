import { api } from '@convex-generated/api';
import type { Doc } from '@convex-generated/dataModel';
import { Link } from '@tanstack/react-router';

import { primaryButtonStyles } from '@/components/Button/Button';
import { useQuery } from '@/integrations/convex/query';
import { withoutDefaultSessions } from '@grandprixpicks/shared/ownPicks';
import { captureAnalyticsEvent } from '@/lib/analytics';

type NextRaceCtaProps = {
  nextRace: Doc<'races'>;
};

/**
 * The hand-off at the end of a finished race weekend. For a visitor arriving
 * cold from search about a race they can no longer pick, it is the page's one
 * way into the game.
 *
 * The section and its link render from loader data, never from the query
 * below, so the internal link is in the SSR HTML. Only the button's wording
 * waits on the viewer, and it has a correct default while it does.
 */
export function NextRaceCta({ nextRace }: NextRaceCtaProps) {
  const nextWeekendPicks = useQuery(api.predictions.myWeekendPredictions, {
    raceId: nextRace._id,
  });
  const hasPicksForNextRace = Object.values(
    withoutDefaultSessions(
      nextWeekendPicks?.predictions,
      nextWeekendPicks?.defaultSessions,
    ),
  ).some((picks) => (picks?.length ?? 0) > 0);

  return (
    <section
      data-testid="next-race-cta"
      className="mx-auto flex max-w-(--page-max) flex-col items-center gap-6 px-4 py-14 text-center md:py-20"
    >
      <h2 className="night-title">
        Next, {nextRace.name.replace(/ Grand Prix$/, '')}
      </h2>
      <Link
        to="/races/$raceSlug"
        params={{ raceSlug: nextRace.slug }}
        className={`${primaryButtonStyles('lg')} w-full max-w-sm`}
        onClick={() =>
          captureAnalyticsEvent('next_race_cta_clicked', {
            race_slug: nextRace.slug,
            has_picks: hasPicksForNextRace,
          })
        }
      >
        {hasPicksForNextRace ? 'View your picks' : 'Make your picks'}
      </Link>
    </section>
  );
}
