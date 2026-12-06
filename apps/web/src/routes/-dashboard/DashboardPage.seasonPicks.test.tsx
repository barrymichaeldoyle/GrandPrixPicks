import { getFunctionName } from 'convex/server';
import { act } from 'react';
import type { ReactNode } from 'react';
import type { Root } from 'react-dom/client';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { SeasonPicksAnnouncedProvider } from '@/lib/seasonPicksFlag';
import {
  SEASON_PICKS_LOCK_AT_2027,
  SEASON_PICKS_TEAMMATES,
  SEASON_PICKS_TOP_FIVE,
  seasonGridFixture,
} from '@/storybook/seasonPicksFixtures';

import { DashboardPage } from './DashboardPage';

/**
 * The dashboard with season picks announced and not: unannounced, it must
 * ask for nothing new and render nothing new. Everything but the centre
 * column's lead cards is stubbed; those cards have tests of their own.
 */

const queryArgs = new Map<string, unknown>();
let answers: Record<string, unknown> = {};

function useQueryMock(reference: never, args: unknown) {
  const name = getFunctionName(reference);
  queryArgs.set(name, args);
  return args === 'skip' ? undefined : answers[name];
}
vi.mock('@/integrations/convex/query', () => ({ useQuery: useQueryMock }));
vi.mock('convex/react', () => ({
  useQuery: useQueryMock,
  useConvexAuth: () => ({ isAuthenticated: true, isLoading: false }),
}));
vi.mock('@/integrations/clerk/auth-curtain', () => ({
  curtainGateName: () => 'dashboard',
  useAuthCurtainGate: () => {},
}));
vi.mock('@/components/AppPageLayout', () => ({
  AppPageLayout: ({ children }: { children: ReactNode }) => (
    <main>{children}</main>
  ),
  RailItem: ({ children }: { children: ReactNode }) => children,
}));
vi.mock('@/components/feed/FeedContent', () => ({
  FeedContent: () => <div data-testid="feed" />,
}));
vi.mock('@/components/feed/LiveClassificationCard', () => ({
  LiveClassificationCard: () => null,
}));
vi.mock('@/components/feed/followSuggestions', () => ({
  useFeedOffersFollows: () => false,
}));
vi.mock('./DashboardSeasonCard', () => ({
  DashboardSeasonCard: ({ leading }: { leading: boolean }) => (
    <section data-testid="dashboard-season-card" data-leading={leading} />
  ),
}));
vi.mock('./DashboardWeekendPicks', () => ({
  DashboardWeekendPicks: () => <section data-testid="weekend-picks" />,
}));
vi.mock('./DashboardSeasonPicksCard', () => ({
  DashboardSeasonPicksCard: ({ leading }: { leading: boolean }) => (
    <section data-testid="dashboard-season-picks-card" data-leading={leading} />
  ),
}));
vi.mock('@/components/dashboard/FeedbackCard', () => ({
  FeedbackCard: () => null,
}));
vi.mock('@/components/dashboard/LatestResultCard', () => ({
  LatestResultCard: () => null,
}));
vi.mock('@/components/dashboard/MyLeaguesCard', () => ({
  MyLeaguesCard: () => null,
}));
vi.mock('@/components/dashboard/ProfileCard', () => ({
  ProfileCard: () => null,
}));
vi.mock('@/components/dashboard/QuickLinksCard', () => ({
  QuickLinksCard: () => null,
}));
vi.mock('@/components/dashboard/RailFooterLinks', () => ({
  RailFooterLinks: () => null,
}));
vi.mock('@/components/dashboard/SeasonStandingCard', () => ({
  SeasonStandingCard: () => null,
}));
vi.mock('@/components/dashboard/SuggestedFollowsCard', () => ({
  SuggestedFollowsCard: () => null,
}));

const OPEN_PICKS = {
  season: 2027,
  lockAt: SEASON_PICKS_LOCK_AT_2027,
  isLocked: false,
  picks: null,
};

function offSeasonAnswers(extra: Record<string, unknown> = {}) {
  return {
    'races:getCurrentWeekend': null,
    'users:me': { _id: 'me', username: 'viewer' },
    'predictions:getMyLatestScoredWeekend': null,
    'leaderboards:getCombinedSeasonLeaderboard': { entries: [] },
    'leagues:getMyLeagues': [],
    'weather:getUpcoming': [],
    'home:getRaceRecap': null,
    'seasonRecap:getMyOffSeasonRecap': {
      season: 2026,
      champions: [],
      viewer: null,
    },
    'seasonPicks:getMySeasonPicks': OPEN_PICKS,
    'seasonPicks:getSeasonPicksGrid': seasonGridFixture(),
    ...extra,
  };
}

describe('DashboardPage: season picks', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    (
      globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
    ).IS_REACT_ACT_ENVIRONMENT = true;
    queryArgs.clear();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  function render(announced: boolean | null) {
    act(() => {
      root.render(
        announced === null ? (
          <DashboardPage />
        ) : (
          <SeasonPicksAnnouncedProvider announced={announced}>
            <DashboardPage />
          </SeasonPicksAnnouncedProvider>
        ),
      );
    });
    return [...container.querySelectorAll('section')].map(
      (section) =>
        `${section.dataset.testid}${section.dataset.leading === 'true' ? ' (leading)' : ''}`,
    );
  }

  it('is unannounced by default: no season picks query, no card', () => {
    answers = offSeasonAnswers();
    expect(render(null)).toEqual(['dashboard-season-card (leading)']);
    expect(queryArgs.get('seasonPicks:getMySeasonPicks')).toBe('skip');
    expect(queryArgs.get('seasonPicks:getSeasonPicksGrid')).toBe('skip');
  });

  it('renders the same page with the flag explicitly off', () => {
    answers = offSeasonAnswers();
    const withoutProvider = render(null);
    const markup = container.innerHTML;
    expect(render(false)).toEqual(withoutProvider);
    expect(container.innerHTML).toBe(markup);
  });

  it('leads with the season picks card while they are open', () => {
    answers = offSeasonAnswers();
    expect(render(true)).toEqual([
      'dashboard-season-picks-card (leading)',
      'dashboard-season-card',
    ]);
    expect(queryArgs.get('seasonPicks:getMySeasonPicks')).toEqual({});
  });

  it('leads with the season picks card ahead of an open weekend too', () => {
    answers = offSeasonAnswers({
      'races:getCurrentWeekend': {
        race: { _id: 'r1', season: 2027, round: 1, slug: 'australia-2027' },
        serverNow: Date.now(),
        isSubmittable: true,
        sessions: [],
      },
    });
    expect(render(true)).toEqual([
      'dashboard-season-picks-card (leading)',
      'weekend-picks',
    ]);
  });

  it('follows the finished season once locked, read-only', () => {
    answers = offSeasonAnswers({
      'seasonPicks:getMySeasonPicks': {
        ...OPEN_PICKS,
        lockAt: Date.now() - 60_000,
        isLocked: true,
        picks: {
          topFive: SEASON_PICKS_TOP_FIVE,
          teammatePicks: SEASON_PICKS_TEAMMATES,
          submittedAt: 0,
          updatedAt: 0,
        },
      },
    });
    expect(render(true)).toEqual([
      'dashboard-season-card (leading)',
      'dashboard-season-picks-card',
    ]);
  });

  it('shows nothing after the lock for a player who made no season picks', () => {
    answers = offSeasonAnswers({
      'seasonPicks:getMySeasonPicks': {
        ...OPEN_PICKS,
        lockAt: Date.now() - 60_000,
        isLocked: true,
      },
    });
    expect(render(true)).toEqual(['dashboard-season-card (leading)']);
  });

  it('gives the lead back when the lock passes with the page open', () => {
    // The query answered before the lock and does not re-run when time
    // passes, so `isLocked` stays false. The card turns itself off by the
    // clock; the page must move the lead with it rather than keep the slot.
    vi.useFakeTimers();
    try {
      answers = offSeasonAnswers({
        'seasonPicks:getMySeasonPicks': {
          ...OPEN_PICKS,
          lockAt: Date.now() + 5_000,
        },
      });
      expect(render(true)).toEqual([
        'dashboard-season-picks-card (leading)',
        'dashboard-season-card',
      ]);
      act(() => {
        vi.advanceTimersByTime(10_000);
      });
      expect(
        [...container.querySelectorAll('section')].map(
          (section) =>
            `${section.dataset.testid}${section.dataset.leading === 'true' ? ' (leading)' : ''}`,
        ),
      ).toEqual(['dashboard-season-card (leading)']);
    } finally {
      vi.useRealTimers();
    }
  });
});
