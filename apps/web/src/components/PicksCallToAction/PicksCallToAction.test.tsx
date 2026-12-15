import { act } from 'react';
import type { Root } from 'react-dom/client';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { picksCtaCopy } from '@/lib/picksCta';

import { PicksCallToAction } from './PicksCallToAction';

/**
 * The announcement switch (`SEASON_PICKS_ANNOUNCED_AT`) is off in the code;
 * these tests throw it for 1 January, the day 2027 season picks open.
 */
vi.mock('@grandprixpicks/shared/seasonPicks', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@grandprixpicks/shared/seasonPicks')>();
  const at = Date.UTC(2027, 0, 1);
  return {
    ...actual,
    SEASON_PICKS_ANNOUNCED_AT: at,
    seasonPicksAnnounced: (now: number, announcedAt: number | null = at) =>
      announcedAt !== null && now >= announcedAt,
  };
});

vi.mock('@tanstack/react-router', () => ({
  Link: ({
    children,
    params,
    to,
    onClick,
  }: {
    children: React.ReactNode;
    params?: { raceSlug: string };
    to: string;
    onClick?: (event: React.MouseEvent<HTMLAnchorElement>) => void;
  }) => (
    <a
      href={params ? to.replace('$raceSlug', params.raceSlug) : to}
      onClick={onClick}
    >
      {children}
    </a>
  ),
}));

/**
 * The overlay portals to the document, so a test asserting on the panel's own
 * container would never see it. Rendering it inline keeps the assertions about
 * whether the picker opened, not about where a portal lands.
 */
vi.mock('@/components/PicksFocusOverlay', () => ({
  PicksFocusOverlay: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="picks-overlay">{children}</div>
  ),
}));

/**
 * What `races.getQuickPickRace` resolves to. `undefined` is the first paint and
 * the server rendering: the panel has to read correctly there too, because that
 * is the markup the edge caches and a crawler sees.
 */
const weekend = vi.hoisted<{
  race:
    | {
        name: string;
        slug: string;
        status?: string;
        round?: number;
        season?: number;
        hasSprint?: boolean;
        qualiLockAt?: number;
        predictionLockAt: number;
        raceStartAt?: number;
      }
    | null
    | undefined;
}>(() => ({ race: undefined }));

vi.mock('@tanstack/react-query', () => ({
  useQuery: (options: { enabled?: boolean }) => ({
    data: options.enabled === false ? undefined : weekend.race,
  }),
}));

vi.mock('@/lib/routeQuery', () => ({
  routeQuery: () => ({}),
}));

vi.mock('@convex-generated/api', () => ({
  api: {
    races: { getQuickPickRace: 'races:getQuickPickRace' },
    seasonReminders: { join: 'seasonReminders:join' },
  },
}));

/** The reminder form's mutation, and what the panel reports when it joins. */
const reminder = vi.hoisted(() => ({
  join: vi.fn(async (_args: { email: string }) => null),
  captured: [] as { name: string; properties?: Record<string, unknown> }[],
}));
vi.mock('convex/react', async (importOriginal) => ({
  ...(await importOriginal<typeof import('convex/react')>()),
  useMutation: () => reminder.join,
}));
vi.mock('@/lib/analytics', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/analytics')>()),
  captureAnalyticsEvent: (
    name: string,
    properties?: Record<string, unknown>,
  ) => {
    reminder.captured.push({ name, properties });
  },
}));

const viewerSession = vi.hoisted(() => ({ isSignedIn: false }));
vi.mock('@/integrations/clerk/useViewerSession', () => ({
  useViewerSession: () => ({
    isSignedIn: viewerSession.isSignedIn,
    confirmedSignedIn: viewerSession.isSignedIn,
    isLoaded: true,
  }),
}));

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

describe('picks call to action', () => {
  let container: HTMLDivElement | null = null;
  let root: Root | null = null;

  beforeEach(() => {
    viewerSession.isSignedIn = false;
    weekend.race = undefined;
    reminder.join.mockClear();
    reminder.captured.length = 0;
  });

  afterEach(() => {
    act(() => root?.unmount());
    container?.remove();
    container = null;
    root = null;
  });

  function render(props: Parameters<typeof PicksCallToAction>[0]) {
    container = document.createElement('div');
    document.body.append(container);
    root = createRoot(container);
    act(() => root!.render(<PicksCallToAction {...props} />));
    return container!;
  }

  /**
   * Clicks a link and reports whether the component prevented the default.
   * A click nobody prevents makes jsdom try to follow the href, which it cannot
   * and logs as "Not implemented: navigation to another Document". So a
   * document listener, which runs after React's root listener, reads the
   * verdict and then cancels the navigation itself.
   */
  function clickLink(link: Element, init: MouseEventInit = {}) {
    let prevented = false;
    function settle(event: Event) {
      prevented = event.defaultPrevented;
      event.preventDefault();
    }
    document.addEventListener('click', settle, { once: true });
    act(() => {
      link.dispatchEvent(
        new MouseEvent('click', { bubbles: true, cancelable: true, ...init }),
      );
    });
    return { prevented };
  }

  function hrefs() {
    return [...container!.querySelectorAll('a')].map((link) =>
      link.getAttribute('href'),
    );
  }

  it('sends a reader with no round in context to the predictions hub', () => {
    render({ placement: 'f1_standings' });

    expect(hrefs()).toContain('/f1-predictions-this-weekend');
  });

  it('links the round directly when the page already knows it', () => {
    render({
      placement: 'guide',
      raceSlug: 'azerbaijan-2026',
      venueName: 'Baku',
    });

    expect(hrefs()).toContain('/races/azerbaijan-2026');
    expect(container!.textContent).toContain('Make your Baku picks');
  });

  it('says an account is needed to save, and only to a signed-out reader', () => {
    render({ placement: 'about' });
    expect(container!.textContent).toContain('needs a free account');

    act(() => root!.unmount());
    container!.remove();
    viewerSession.isSignedIn = true;
    render({ placement: 'about' });
    expect(container!.textContent).not.toContain('needs a free account');
  });

  it('does not link the scoring page to itself', () => {
    render({ placement: 'how_to_play' });

    expect(hrefs()).not.toContain('/how-to-play');
  });

  it('offers scoring to a newcomer and nothing extra to a player', () => {
    render({ placement: 'about' });
    expect(hrefs()).toContain('/how-to-play');
    expect(hrefs()).not.toContain('/leaderboard');

    act(() => root!.unmount());
    container!.remove();
    viewerSession.isSignedIn = true;
    render({ placement: 'about' });
    // A signed-in reader already has the leaderboard in the header and the
    // footer, so the panel leaves its one button alone.
    expect(hrefs()).toEqual(['/f1-predictions-this-weekend']);
  });

  it('names the weekend it resolved, once the round arrives', () => {
    // A Saturday lock two days out, so the line is a real deadline rather than
    // one that has already passed.
    const lockAt = Date.now() + 2 * 24 * 60 * 60 * 1000;
    weekend.race = {
      name: 'Spanish Grand Prix',
      slug: 'spain-2026',
      qualiLockAt: lockAt,
      predictionLockAt: lockAt + 60 * 60 * 1000,
    };
    render({ placement: 'guide' });

    expect(container!.textContent).toContain('Make your Spanish GP picks');
    expect(container!.textContent).toContain('Qualifying picks lock');
  });

  it('reads generically until the round resolves', () => {
    // The cached SSR markup and the first paint. Naming a round here is the
    // bug this panel must not have: the edge holds the HTML for an hour.
    render({ placement: 'guide' });

    expect(container!.textContent).toContain("This weekend's picks");
    expect(container!.textContent).not.toContain('picks lock');
  });

  it('asks for no weekend when the page already named one', () => {
    // The query is skipped, so nothing resolves even though a race is set.
    weekend.race = {
      name: 'Spanish Grand Prix',
      slug: 'spain-2026',
      predictionLockAt: Date.now() + 60 * 60 * 1000,
    };
    render({
      placement: 'guide',
      raceSlug: 'azerbaijan-2026',
      venueName: 'Baku',
    });

    expect(container!.textContent).toContain('Make your Baku picks');
    expect(container!.textContent).not.toContain('Spanish');
  });

  it('drops the deadline line once the weekend is fully locked', () => {
    const lockedAt = Date.now() - 60 * 60 * 1000;
    weekend.race = {
      name: 'Spanish Grand Prix',
      slug: 'spain-2026',
      qualiLockAt: lockedAt,
      predictionLockAt: lockedAt,
    };
    render({ placement: 'guide' });

    expect(container!.textContent).toContain('Make your Spanish GP picks');
    expect(container!.textContent).not.toContain('picks lock');
  });

  it('opens the picker in place instead of leaving the page', () => {
    // A weekend still open for picks: quali has not locked.
    const lockAt = Date.now() + 2 * 24 * 60 * 60 * 1000;
    weekend.race = {
      name: 'Spanish Grand Prix',
      slug: 'spain-2026',
      status: 'upcoming',
      round: 14,
      season: 2026,
      qualiLockAt: lockAt,
      predictionLockAt: lockAt + 60 * 60 * 1000,
      raceStartAt: lockAt + 2 * 60 * 60 * 1000,
    };
    const el = render({ placement: 'guide' });
    const cta = el.querySelector('a[href="/f1-predictions-this-weekend"]');

    act(() => {
      cta!.dispatchEvent(
        new MouseEvent('click', { bubbles: true, cancelable: true }),
      );
    });

    expect(el.querySelector('[data-testid="picks-overlay"]')).not.toBeNull();
  });

  it('leaves a modified click to the browser', () => {
    const lockAt = Date.now() + 2 * 24 * 60 * 60 * 1000;
    weekend.race = {
      name: 'Spanish Grand Prix',
      slug: 'spain-2026',
      status: 'upcoming',
      round: 14,
      season: 2026,
      qualiLockAt: lockAt,
      predictionLockAt: lockAt + 60 * 60 * 1000,
      raceStartAt: lockAt + 2 * 60 * 60 * 1000,
    };
    const el = render({ placement: 'guide' });
    const cta = el.querySelector('a[href="/f1-predictions-this-weekend"]');

    // Cmd-click is "open this in a tab", not "start picking here".
    const { prevented } = clickLink(cta!, { metaKey: true });

    expect(el.querySelector('[data-testid="picks-overlay"]')).toBeNull();
    expect(prevented).toBe(false);
  });

  it('stays a link once the weekend can take no more picks', () => {
    // Race locked: the overlay would open on a picker that can save nothing.
    const lockedAt = Date.now() - 60 * 60 * 1000;
    weekend.race = {
      name: 'Spanish Grand Prix',
      slug: 'spain-2026',
      status: 'locked',
      round: 14,
      season: 2026,
      qualiLockAt: lockedAt,
      predictionLockAt: lockedAt,
      raceStartAt: lockedAt,
    };
    const el = render({ placement: 'guide' });
    const cta = el.querySelector('a[href="/f1-predictions-this-weekend"]');

    const { prevented } = clickLink(cta!);

    expect(el.querySelector('[data-testid="picks-overlay"]')).toBeNull();
    expect(prevented).toBe(false);
  });

  it('names the viewer’s existing picks instead of asking again', () => {
    viewerSession.isSignedIn = true;
    render({ hasPicks: true, placement: 'guide', venueName: 'Baku' });

    expect(container!.textContent).toContain('Your Baku picks are in');
    expect(container!.textContent).toContain('Review your picks');
  });
  describe('between seasons (no weekend resolves)', () => {
    afterEach(() => {
      vi.useRealTimers();
    });

    function at(now: number) {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(now);
      weekend.race = null;
    }

    it('offers a signed-out reader the reminder before season picks open', () => {
      at(Date.UTC(2026, 11, 10, 12));
      const panel = render({ placement: 'f1_standings' });
      expect(panel.querySelector('h2')?.textContent).toBe(
        'Season picks open on 1 Jan',
      );
      expect(panel.textContent).toContain(
        'Predict the 2027 championship Top 5 and every team-mate battle before testing starts on 24 Feb.',
      );
      expect(panel.textContent).not.toContain('Make your picks');
      // The form itself, not a link to the landing page's.
      expect(hrefs()).toEqual([]);
      const form = panel.querySelector('form');
      expect(form?.textContent).toContain('Get one email when 2027 picks open');
      // At the foot of a page it must not hide the header's button.
      expect(form?.hasAttribute('data-page-cta')).toBe(false);
    });

    it('takes the reminder address in the panel and says where it came from', async () => {
      at(Date.UTC(2026, 11, 10, 12));
      const panel = render({ placement: 'team_mate_battles' });
      const input = panel.querySelector<HTMLInputElement>(
        'input[type="email"]',
      );
      const form = panel.querySelector('form');
      input!.value = 'fan@example.com';
      await act(async () => {
        form!.dispatchEvent(
          new Event('submit', { bubbles: true, cancelable: true }),
        );
      });
      expect(reminder.join).toHaveBeenCalledWith({ email: 'fan@example.com' });
      expect(reminder.captured).toContainEqual({
        name: 'season_reminder_joined',
        properties: { season: 2027, placement: 'team_mate_battles' },
      });
      expect(panel.textContent).toContain(
        'We’ll email fan@example.com when 2027 picks open.',
      );
    });

    it('has no button for a signed-in reader before they open', () => {
      at(Date.UTC(2026, 11, 10, 12));
      viewerSession.isSignedIn = true;
      const panel = render({ placement: 'f1_standings' });
      expect(panel.querySelector('h2')?.textContent).toBe(
        'Season picks open on 1 Jan',
      );
      expect(hrefs()).toEqual([]);
      expect(panel.querySelector('form')).toBeNull();
    });

    it('sends everyone to season picks while they are open', () => {
      at(Date.UTC(2027, 0, 10, 12));
      const panel = render({ placement: 'guide' });
      expect(panel.querySelector('h2')?.textContent).toBe(
        'Season picks are open',
      );
      expect(panel.textContent).toContain('Make your season picks');
      expect(hrefs()).toEqual(['/']);
    });
  });
});

describe('picks call to action copy', () => {
  it('never repeats the button text as the heading', () => {
    for (const state of ['signed-out', 'no-picks', 'has-picks'] as const) {
      for (const venue of [undefined, 'Baku']) {
        const copy = picksCtaCopy(state, venue);
        expect(copy.heading).not.toBe(copy.action);
      }
    }
  });
});
