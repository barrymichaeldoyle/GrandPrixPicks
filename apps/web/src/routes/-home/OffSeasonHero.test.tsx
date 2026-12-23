import { act } from 'react';
import type { ReactNode } from 'react';
import type { Root } from 'react-dom/client';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { nextOpener, OffSeasonHero } from './OffSeasonHero';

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
    to,
    params,
    className,
  }: {
    children?: ReactNode;
    to: string;
    params?: { username?: string };
    className?: string;
  }) => (
    <a
      href={params?.username ? to.replace('$username', params.username) : to}
      className={className}
    >
      {children}
    </a>
  ),
}));

vi.mock('@/lib/analytics', () => ({ captureAnalyticsEvent: () => {} }));

const requestSignIn = vi.fn();
const requestPickSaveSignIn = vi.fn();
vi.mock('@/integrations/clerk/runtime-control', () => ({
  useClerkRuntimeControl: () => ({
    requestSignIn,
    requestPickSaveSignIn,
    signInPending: false,
  }),
  useClerkWarmHandlers: () => ({}),
}));

const PICKED_TOP_FIVE = ['d1', 'd2', 'd3', 'd4', 'd5'];
const PICKED_TEAM_MATES = [{ team: 'Ferrari', driverId: 'd1' }];

/** Rendered inline, and only while open, so the test sees what it holds. */
vi.mock('@/components/PicksFocusOverlay', () => ({
  PicksFocusOverlay: ({
    open,
    children,
  }: {
    open: boolean;
    children: ReactNode;
  }) => (open ? <div data-testid="picks-overlay">{children}</div> : null),
}));

/**
 * The editor itself is the dashboard's and has its own tests. This stands in
 * for a visitor who completes both steps and presses save.
 */
vi.mock('@/components/seasonPicks/PicksEditor', () => ({
  PicksEditor: ({
    initialTopFive,
    saveNote,
    onSave,
  }: {
    initialTopFive: string[];
    saveNote?: string;
    onSave: (
      topFive: string[],
      choices: { team: string; driverId: string }[],
    ) => Promise<void>;
  }) => (
    <div>
      <p data-testid="editor-start">{initialTopFive.join(',')}</p>
      <p>{saveNote}</p>
      <button
        type="button"
        onClick={() => void onSave(PICKED_TOP_FIVE, PICKED_TEAM_MATES)}
      >
        Save season picks
      </button>
    </div>
  ),
}));

const join = vi.fn(async (_args: { email: string }) => null);
/**
 * Under Vitest `@/integrations/convex/query` is `convex/react`
 * (`vite.config.ts`), so the season-picks grid, read once the overlay opens,
 * comes from here too.
 */
vi.mock('convex/react', () => ({
  useMutation: () => join,
  useQuery: (_query: unknown, args: unknown) =>
    args === 'skip' ? undefined : { season: 2027, teams: [], drivers: [] },
}));

const now = Date.UTC(2026, 11, 14, 12);

describe('nextOpener', () => {
  it('counts whole days to the first 2027 race day', () => {
    const opener = nextOpener(now);
    expect(opener?.round.round).toBe(1);
    expect(opener?.round.slug).toBe('bahrain');
    // 14 Mar 2027 00:00 UTC is 89.5 days after 14 Dec 12:00: rounded up.
    expect(opener?.days).toBe(90);
  });
});

describe('OffSeasonHero', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it('leads with the next playable date and shows the previous podium', () => {
    act(() =>
      root.render(
        <OffSeasonHero
          now={now}
          podium={{
            season: 2026,
            players: [
              { rank: 1, userId: 'a', username: 'OvercutKing', points: 612 },
              { rank: 2, userId: 'b', username: 'ApexPredator', points: 579 },
              { rank: 3, userId: 'c', username: 'UndercutAce', points: 566 },
            ],
          }}
        />,
      ),
    );
    expect(container.querySelector('h1')?.textContent).toBe(
      'Season picks open on 1 Jan',
    );
    expect(container.textContent).toContain(
      'Predict the 2027 championship Top 5 and every team-mate battle before testing starts on 24 Feb.',
    );
    expect(container.textContent).toContain(
      'Round 1 · Bahrain Grand Prix · Sun 14 Mar',
    );
    expect(container.textContent).toContain('2026 final standings');
    const winner = container.querySelector('a[href="/p/OvercutKing"]');
    expect(winner?.textContent).toContain('P1');
    expect(winner?.textContent).toContain('OvercutKing612pts');
    expect(container.textContent).toContain('Gap to first −33');
    expect(
      container.querySelector('[aria-current=step]')?.textContent,
    ).toContain('Season picks');
    expect(container.querySelector('a[href="/p/OvercutKing"]')).not.toBeNull();
    expect(container.querySelector('a[href="/p/UndercutAce"]')).not.toBeNull();
    expect(
      container.querySelector('a[href="/f1-2027-calendar"]'),
    ).not.toBeNull();
  });

  it('takes an address for one email when picks open', async () => {
    act(() => root.render(<OffSeasonHero now={now} podium={null} />));
    const form = container.querySelector<HTMLFormElement>(
      '[data-testid="season-reminder-form"]',
    );
    expect(form?.textContent).toContain('Get one email when 2027 picks open');
    const input = form?.querySelector<HTMLInputElement>('input[name="email"]');
    if (!form || !input) {
      throw new Error('no reminder form');
    }
    input.value = 'fan@example.com';
    await act(async () => {
      form.dispatchEvent(
        new Event('submit', { bubbles: true, cancelable: true }),
      );
    });
    expect(join).toHaveBeenCalledWith({ email: 'fan@example.com' });
    expect(container.textContent).toContain(
      'We’ll email fan@example.com when 2027 picks open.',
    );
  });

  it('leaves the champion and standings out when there are none', () => {
    act(() => root.render(<OffSeasonHero now={now} podium={null} />));
    expect(container.textContent).not.toContain('2026 champion');
    expect(container.textContent).not.toContain('final standings');
  });

  it('lights one pod per milestone passed', () => {
    function lit(at: number) {
      act(() => root.render(<OffSeasonHero now={at} podium={null} />));
      return [...container.querySelectorAll('.gpp-start-light')].map(
        (light) =>
          `${light.hasAttribute('data-lit') ? '●' : '○'} ${light.textContent}`,
      );
    }
    expect(lit(now)).toEqual([
      '● Calendar out, done',
      '● Grid set, done',
      '○ Season picks1 Jan, to come',
      '○ Testing24 Feb, to come',
      '○ Bahrain14 Mar, to come',
    ]);
    expect(lit(Date.UTC(2027, 0, 1))).toEqual([
      '● Calendar out, done',
      '● Grid set, done',
      '● Season picks1 Jan, done',
      '○ Testing24 Feb, to come',
      '○ Bahrain14 Mar, to come',
    ]);
  });

  it('lets a signed-out visitor make season picks, then asks for an email to keep them', () => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    act(() =>
      root.render(
        <OffSeasonHero now={Date.UTC(2027, 0, 10, 12)} podium={null} />,
      ),
    );
    function start() {
      const button = container.querySelector<HTMLButtonElement>(
        '[data-testid="guest-season-picks-start"]',
      );
      act(() => button?.click());
    }

    start();
    // No account asked for before the first pick.
    expect(requestSignIn).not.toHaveBeenCalled();
    expect(requestPickSaveSignIn).not.toHaveBeenCalled();
    expect(
      container.querySelector('[data-testid="editor-start"]')?.textContent,
    ).toBe('');
    expect(container.textContent).toContain('Free with an email.');

    const save = [...container.querySelectorAll('button')].find(
      (candidate) => candidate.textContent === 'Save season picks',
    );
    act(() => save?.click());

    expect(requestPickSaveSignIn).toHaveBeenCalledTimes(1);
    const overlay = container.querySelector('[data-testid="picks-overlay"]');
    expect(overlay).toBeNull();
    const draft = window.localStorage.getItem('gpp:web:season-picks:2027');
    expect(JSON.parse(draft ?? 'null')).toMatchObject({
      topFive: PICKED_TOP_FIVE,
      teammatePicks: PICKED_TEAM_MATES,
    });
    const flag = 'gpp:web:season-picks:2027:pending-submit';
    expect(window.sessionStorage.getItem(flag)).toBe('landing_season_picks');

    // Closing the email dialog and coming back finds the picks where they were.
    start();
    expect(
      container.querySelector('[data-testid="editor-start"]')?.textContent,
    ).toBe('d1,d2,d3,d4,d5');
  });

  it('asks for season picks while they are open, then goes back to the reminder', () => {
    act(() =>
      root.render(
        <OffSeasonHero now={Date.UTC(2027, 0, 10, 12)} podium={null} />,
      ),
    );
    expect(container.querySelector('h1')?.textContent).toBe(
      'Season picks are open',
    );
    expect(container.textContent).toContain('before testing starts on 24 Feb.');
    expect(
      container.querySelector('[data-testid="season-reminder-form"]'),
    ).toBeNull();
    expect(
      container.querySelector('[data-testid="guest-season-picks-start"]'),
    ).not.toBeNull();

    act(() =>
      root.render(
        <OffSeasonHero now={Date.UTC(2027, 1, 25, 12)} podium={null} />,
      ),
    );
    expect(container.textContent).toContain('Predict the F1 Top 5 in 2027.');
    expect(
      container.querySelector('[data-testid="season-reminder-form"]'),
    ).not.toBeNull();
  });
});
