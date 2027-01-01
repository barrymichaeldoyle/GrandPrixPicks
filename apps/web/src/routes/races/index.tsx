import { api } from '@convex-generated/api';
import { createFileRoute, Link } from '@tanstack/react-router';

import { setRaceDataCacheHeaders } from '@/lib/publicPageCacheHeaders';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';

import { DevNowPanel } from '@/components/DevNowPanel';
import { PageHeader } from '@/components/PageHeader';
import { RaceCard } from '@/components/RaceCard';
import { TabSwitch } from '@/components/TabSwitch';
import { SHOW_DEV_TIME_CONTROLS } from '@/lib/devFlags';
import { routeQuery } from '@/lib/routeQuery';
import { isSeasonOver } from '@/lib/seasonOver';
import {
  breadcrumbSchema,
  CURRENT_SEASON,
  pageMeta,
  siteConfig,
} from '@/lib/site';
import { useNow } from '@/lib/testing/now';

export const Route = createFileRoute('/races/')({
  component: RacesPage,
  loader: async ({ context }) => {
    await setRaceDataCacheHeaders();

    const [currentSeason, nextRace] = await Promise.all([
      context.queryClient.ensureQueryData(
        routeQuery(api.races.listCurrentSeason),
      ),
      context.queryClient.ensureQueryData(routeQuery(api.races.getNextRace)),
    ]);
    return {
      races: currentSeason.races,
      season: currentSeason.season,
      nextRace,
    };
  },
  head: ({ loaderData }) => {
    // The year is loader data, not a literal. This page used to announce 2026
    // in its title, description and structured data, which meant a season
    // rollover silently shipped a calendar labelled with last year.
    const season = loaderData?.season ?? CURRENT_SEASON;
    // A finished season has nothing left to predict, so the description stops
    // offering it. Read from the calendar, so it reads right again once the
    // next season's rounds are on it.
    const seasonOver =
      loaderData != null && isSeasonOver(loaderData.races, loaderData.nextRace);
    const meta = pageMeta({
      title: `${season} F1 Race Calendar & Predictions | Grand Prix Picks`,
      description: seasonOver
        ? `All ${loaderData.races.length} rounds of the ${season} Formula 1 season, sprint weekends included. Open any Grand Prix for its session times and results.`
        : `Browse the full ${season} Formula 1 calendar. Make your top 5 predictions for upcoming Grands Prix, track results, and climb the season leaderboard.`,
      path: '/races',
    });

    // Only the selected tab's races are in the markup, so the ItemList is the
    // one place a crawler sees the whole calendar from this page.
    const races = [...(loaderData?.races ?? [])].sort(
      (a, b) => a.round - b.round,
    );

    return {
      ...meta,
      scripts: [
        {
          type: 'application/ld+json',
          children: JSON.stringify({
            '@context': 'https://schema.org',
            '@graph': [
              {
                '@type': 'CollectionPage',
                '@id': `${siteConfig.url}/races#page`,
                url: `${siteConfig.url}/races`,
                name: `${season} F1 race calendar`,
                inLanguage: 'en',
                isPartOf: { '@id': `${siteConfig.url}/#app` },
              },
              breadcrumbSchema('/races', [{ name: 'Races', path: '/races' }]),
              {
                '@type': 'ItemList',
                '@id': `${siteConfig.url}/races#calendar`,
                name: `${season} Formula 1 race calendar`,
                numberOfItems: races.length,
                itemListElement: races.map((race, index) => ({
                  '@type': 'ListItem',
                  position: index + 1,
                  name: race.name,
                  url: `${siteConfig.url}/races/${race.slug}`,
                })),
              },
            ],
          }),
        },
      ],
    };
  },
});

function RacesPage() {
  const {
    races: initialRaces,
    season: initialSeason,
    nextRace: initialNextRace,
  } = Route.useLoaderData();
  // These are also the observers that keep the loader's cache entries
  // subscribed; without them the entries would sit unwatched behind an
  // infinite stale time.
  const { data: liveSeason } = useQuery(
    routeQuery(api.races.listCurrentSeason),
  );
  const { data: liveNextRace } = useQuery(routeQuery(api.races.getNextRace));
  const races = liveSeason?.races ?? initialRaces;
  const season = liveSeason?.season ?? initialSeason;
  const nextRace = liveNextRace ?? initialNextRace;
  const now = useNow(0);
  // Null until the reader picks a tab, so the default can follow the data.
  const [selectedView, setView] = useState<
    'upcoming' | 'completed' | 'all' | null
  >(null);
  const orderedRaces = [...races].sort((a, b) => a.round - b.round);
  const seasonOver = isSeasonOver(races, nextRace);
  // Once nothing is left to race, an "Upcoming" tab that opens empty is a
  // dead end: lead with the rounds that ran.
  const view = selectedView ?? (seasonOver ? 'completed' : 'upcoming');

  const displayedRaces = orderedRaces.filter((race) => {
    if (view === 'all') {
      return true;
    }
    const isCompleted =
      race.status === 'finished' || race.status === 'cancelled';
    if (view === 'completed') {
      return isCompleted;
    }
    return !isCompleted && (nextRace == null || race.round >= nextRace.round);
  });
  // `getNextRace` is null until picks open, which can be weeks after the
  // calendar is up. The next round is still the next round.
  const highlightedRace =
    nextRace ??
    orderedRaces.find(
      (race) => race.status !== 'finished' && race.status !== 'cancelled',
    );
  const featuredRace =
    nextRace ??
    orderedRaces.find((race) => race.status !== 'cancelled') ??
    null;
  return (
    <>
      <div className="mx-auto max-w-(--page-max) px-4 py-6 md:py-10">
        <PageHeader
          title={`${season} race calendar`}
          subtitle={seasonOver ? `The ${season} season is over.` : undefined}
          actionsPlacement="trailing"
          actions={
            orderedRaces.length > 0 ? (
              <TabSwitch
                value={view}
                onChange={setView}
                options={[
                  { value: 'upcoming', label: 'Upcoming' },
                  { value: 'completed', label: 'Completed' },
                  { value: 'all', label: 'All' },
                ]}
                className="flex w-full gap-1 sm:w-auto"
                buttonClassName="flex-1"
                ariaLabel="Filter races"
              />
            ) : undefined
          }
        />
        {orderedRaces.length === 0 ? (
          <p className="night-panel px-5 py-10 text-center text-xl font-black">
            No races scheduled yet
          </p>
        ) : displayedRaces.length === 0 ? (
          <p className="night-panel px-5 py-10 text-center text-xl font-black">
            {view === 'completed' ? 'No races finished yet' : 'No races left'}
          </p>
        ) : (
          <ol className="space-y-2 md:space-y-2.5">
            {displayedRaces.map((race) => (
              <li key={race._id}>
                <RaceCard
                  race={race}
                  isNext={race._id === highlightedRace?._id}
                />
              </li>
            ))}
          </ol>
        )}

        {/*
          Every round, linked, regardless of which tab is showing. The rows
          above follow the selected filter, so on a default load a crawler sees
          the upcoming races and nothing else, and a completed round would drop
          out of the crawlable site.
        */}
        {orderedRaces.length > 0 ? (
          <nav aria-label="All rounds" className="mt-12">
            <h2 className="text-xl font-black">Every round</h2>
            {/* 24px rows are fine under a mouse and tight under a thumb,
                so coarse pointers get 44px rows and drop the gap. */}
            <ul className="mt-3 grid gap-x-6 gap-y-2 sm:grid-cols-2 lg:grid-cols-3 pointer-coarse:gap-y-0">
              {orderedRaces.map((race) => (
                <li key={race._id}>
                  <Link
                    to="/races/$raceSlug"
                    params={{ raceSlug: race.slug }}
                    className="night-link pointer-coarse:inline-flex pointer-coarse:min-h-11 pointer-coarse:items-center"
                  >
                    Round {race.round}: {race.name}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ) : null}
      </div>
      {SHOW_DEV_TIME_CONTROLS ? (
        <DevNowPanel race={featuredRace} now={now} />
      ) : null}
    </>
  );
}
