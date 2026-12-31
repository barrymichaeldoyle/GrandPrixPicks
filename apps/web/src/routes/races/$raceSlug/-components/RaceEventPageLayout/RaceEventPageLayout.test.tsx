import type { ComponentProps, ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

import { RaceEventPageLayout } from './RaceEventPageLayout';

vi.mock('@/components/RaceDetailHeader', () => ({
  RaceDetailHeader: ({ entry }: { entry?: ReactNode }) => (
    <>
      <h1>Race</h1>
      {entry}
    </>
  ),
}));

type Props = ComponentProps<typeof RaceEventPageLayout>;

function pageProps(): Props {
  return {
    race: { status: 'upcoming' } as Props['race'],
    viewer: { isSignedIn: false, isAuthLoaded: true },
    isPredictionsLoading: false,
    weekendStatus: {
      hasPredictions: false,
      hasH2HPredictions: false,
      hasPublishedResults: false,
      allEventsScored: false,
      pointsSoFar: 0,
      scoredEventCount: 0,
    },
    schedule: {
      weekendSessions: ['quali', 'race'],
      trackTimeZone: 'UTC',
      getStartAt: () => 0,
      getLockAt: () => 0,
      isPublished: () => false,
    },
    selectedSession: 'quali',
    onSelectedSessionChange: () => {},
    sessionTabOptions: [],
    showSessionTabs: false,
    sessions: <section>Timetable</section>,
    results: <section>Published results</section>,
  };
}

function render(props: Props) {
  return renderToStaticMarkup(<RaceEventPageLayout {...props} />);
}

/** Every one of them is on the page, in this order. */
function expectOrder(html: string, words: readonly string[]) {
  const found = words.map((word) => html.indexOf(word));
  expect(found).not.toContain(-1);
  expect(found).toEqual([...found].sort((a, b) => a - b));
}

describe('race page order', () => {
  it('puts the way in above one timetable while the race is open', () => {
    const html = render({
      ...pageProps(),
      entry: <button>Pick your 5</button>,
    });
    expectOrder(html, ['Pick your 5', 'Timetable']);
    expect(html.match(/Timetable/g)).toHaveLength(1);
    expect(html).not.toContain('Published results');
  });

  it('shows a published session while later sessions remain open', () => {
    const props = pageProps();
    props.weekendStatus.hasPublishedResults = true;
    props.schedule.isPublished = () => true;
    props.picks = <section>Open picks</section>;
    const html = render(props);
    expect(html).toContain('Published results');
    expect(html).not.toContain('Open picks');
  });

  it('shows the picks for a session that has no result yet', () => {
    const props = pageProps();
    props.weekendStatus.hasPublishedResults = true;
    props.picks = <section>Open picks</section>;
    const html = render(props);
    expect(html).toContain('Open picks');
    expect(html).not.toContain('Published results');
  });

  it('runs result, weekend, everyone, picks, news, track, next round', () => {
    const props = pageProps();
    props.race.status = 'finished';
    props.weekendStatus.hasPublishedResults = true;
    props.schedule.isPublished = () => true;
    const html = render({
      ...props,
      points: <p>42 points</p>,
      board: <p>Everyone</p>,
      allPicks: <p>All picks</p>,
      startingGrid: <p>The grid</p>,
      report: <p>Race report</p>,
      news: <p>News</p>,
      track: <p>The track</p>,
      closing: <p>Next round</p>,
    });
    expectOrder(html, [
      'Timetable',
      '42 points',
      'Published results',
      'Everyone',
      'All picks',
      'The grid',
      'Race report',
      'News',
      'The track',
      'Next round',
    ]);
  });

  it('holds the picks, not the public page, while sign-in resolves', () => {
    const props = pageProps();
    props.viewer.isAuthLoaded = false;
    props.picks = <section>Open picks</section>;
    const html = render({ ...props, news: <p>News</p> });
    expect(html).toContain('race-page-loading');
    expect(html).not.toContain('Open picks');
    expectOrder(html, ['Timetable', 'News']);
  });
});
