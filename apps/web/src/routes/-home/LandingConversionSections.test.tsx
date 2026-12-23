import { act } from 'react';
import type { MouseEventHandler, ReactNode } from 'react';
import type { Root } from 'react-dom/client';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { CompetitionSection } from './CompetitionSection';
import { ScoringSection } from './ScoringSection';

vi.mock('@tanstack/react-router', () => ({
  Link: ({
    children,
    to,
    hash,
    search,
    className,
    onClick,
  }: {
    children?: ReactNode;
    to: string;
    hash?: string;
    search?: { time?: string };
    className?: string;
    onClick?: MouseEventHandler<HTMLAnchorElement>;
  }) => (
    <a
      href={hash ? `${to}#${hash}` : to}
      className={className}
      data-time={search?.time}
      onClick={onClick}
    >
      {children}
    </a>
  ),
}));

vi.mock('@/lib/analytics', () => ({ captureAnalyticsEvent: () => {} }));

describe('landing conversion sections', () => {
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

  it('explains every scoring band without relying on colour alone', () => {
    act(() => root.render(<ScoringSection />));

    expect(container.textContent).toContain('How scoring works');
    expect(container.textContent).toContain(
      'Pick the top five in order for up to 25 points per session.',
    );
    expect(container.textContent).toContain('5 pointsExact position');
    expect(container.textContent).toContain('3 pointsOne place off');
    expect(container.textContent).toContain('1 pointTwo or more places off');
    // The worked example's total is the sum of its rows.
    const total = container.querySelector('[aria-live="polite"]');
    const change = container.querySelector('button')!;
    expect(total?.textContent).toContain('10 / 25');
    act(() => change.click());
    expect(total?.textContent).toContain('19 / 25');
    expect(
      container.querySelector('tbody tr:last-child')?.textContent,
    ).toContain('P5P6+3');
    act(() => change.click());
    expect(total?.textContent).toContain('25 / 25');
    act(() => change.click());
    expect(total?.textContent).toContain('10 / 25');
    expect(container.querySelector('a')?.getAttribute('href')).toBe(
      '/how-to-play',
    );
    expect(container.querySelector('a[href="/f1-standings"]')).not.toBeNull();
    expect(
      container.querySelector('a[href="/guides/$guideSlug"]'),
    ).not.toBeNull();
  });

  it('links the season and race results separately and skips anonymous profiles', () => {
    const players = [
      { rank: 1, userId: 'u', username: 'Anonymous', points: 88 },
    ];
    act(() =>
      root.render(
        <CompetitionSection
          picksAnchorId={null}
          podium={{ season: 2026, players }}
          board={{
            raceName: 'Abu Dhabi Grand Prix',
            raceSlug: 'abu-dhabi',
            round: 22,
            playerCount: 1,
            players,
          }}
        />,
      ),
    );
    expect(
      container.querySelector('a[data-time="season"]')?.textContent,
    ).toContain('2026 final standings');
    expect(
      container.querySelector('a[data-time="weekend"]')?.textContent,
    ).toContain('Abu Dhabi Grand Prix');
    expect(container.querySelector('a[href="/p/$username"]')).toBeNull();
    act(() =>
      root.render(<CompetitionSection picksAnchorId={null} board={null} />),
    );
    expect(container.textContent).toBe('');
  });

  it('shows the real weekend board and nothing invented', () => {
    act(() =>
      root.render(
        <CompetitionSection
          picksAnchorId="landing-picks"
          board={{
            raceName: 'Dutch Grand Prix',
            raceSlug: 'dutch-grand-prix',
            round: 12,
            playerCount: 14,
            players: [
              {
                rank: 1,
                userId: 'user-1',
                username: 'overcut-king',
                points: 93,
              },
              {
                rank: 2,
                userId: 'user-2',
                username: 'apex-predator',
                points: 81,
              },
            ],
          }}
        />,
      ),
    );

    expect(container.textContent).toContain(
      'Everyone starts each Grand Prix on zero.',
    );
    // The board is one race weekend, named, not the season table. The head
    // count stays off it: a small number reads as a small game.
    expect(container.textContent).toContain('Dutch Grand Prix');
    expect(container.textContent).toContain('Round 12');
    expect(container.textContent).not.toContain('14 players');
    // The handle, never a display name: public boards are named by username.
    expect(container.textContent).toContain('overcut-king');
    expect(container.textContent).not.toContain('Example');
    expect(container.querySelector('a[href="/leaderboard"]')).not.toBeNull();
    // The section's own call to action, back to the picker it argues for.
    expect(container.querySelector('a[href="#landing-picks"]')).not.toBeNull();
  });
});
