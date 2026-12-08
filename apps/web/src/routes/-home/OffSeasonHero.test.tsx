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
vi.mock('@/integrations/clerk/runtime-control', () => ({
  useClerkRuntimeControl: () => ({ requestSignIn, signInPending: false }),
  useClerkWarmHandlers: () => ({}),
}));

const join = vi.fn(async (_args: { email: string }) => null);
vi.mock('convex/react', () => ({ useMutation: () => join }));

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

  it('reads as one sentence about next season, and shows how the last ended', () => {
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
      'Lights out in 90 days',
    );
    expect(container.textContent).toContain(
      'Season picks open on 1 Jan: predict the 2027 championship Top 5 and every team-mate battle before testing. Round 1 is the Bahrain Grand Prix on Sun 14 Mar.',
    );
    expect(container.textContent).toContain(
      '2026 champion OvercutKing · 612 pts',
    );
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
    expect(container.textContent).not.toContain('Final standings');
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

  it('asks for season picks while they are open, then goes back to the reminder', () => {
    act(() =>
      root.render(
        <OffSeasonHero now={Date.UTC(2027, 0, 10, 12)} podium={null} />,
      ),
    );
    expect(container.textContent).toContain(
      'Season picks are open until testing starts on 24 Feb: predict the 2027 championship Top 5 and every team-mate battle.',
    );
    expect(
      container.querySelector('[data-testid="season-reminder-form"]'),
    ).toBeNull();
    const button = [...container.querySelectorAll('button')].find(
      (candidate) => candidate.textContent === 'Make your season picks',
    );
    act(() => button?.click());
    expect(requestSignIn).toHaveBeenCalledTimes(1);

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
