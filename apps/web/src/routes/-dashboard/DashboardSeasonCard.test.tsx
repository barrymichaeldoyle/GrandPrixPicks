import { act } from 'react';
import type { ReactNode } from 'react';
import type { Root } from 'react-dom/client';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { OffSeasonRecap } from './DashboardSeasonCard';
import { DashboardSeasonCard } from './DashboardSeasonCard';

vi.mock('@tanstack/react-router', () => ({
  Link: ({
    children,
    to,
    params,
    className,
  }: {
    children?: ReactNode;
    to: string;
    params?: Record<string, string>;
    className?: string;
  }) => (
    <a
      href={Object.entries(params ?? {}).reduce(
        (href, [key, value]) => href.replace(`$${key}`, value),
        to,
      )}
      className={className}
    >
      {children}
    </a>
  ),
}));

vi.mock('@/lib/analytics', () => ({ captureAnalyticsEvent: () => {} }));

const base: OffSeasonRecap = {
  season: 2026,
  champions: [
    {
      userId: 'champ' as OffSeasonRecap['champions'][number]['userId'],
      username: 'duels',
    },
  ],
  // Ranked on the same season board that names the champion.
  viewer: {
    username: 'viewer',
    points: 66,
    rank: 2,
    players: 2,
    bestWeekend: {
      raceSlug: 'monaco-2026',
      raceName: 'Monaco Grand Prix',
      round: 8,
      points: 41,
      rank: 1,
      players: 2,
    },
  },
};

describe('DashboardSeasonCard', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    (
      globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
    ).IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  function render(offSeason: OffSeasonRecap, leading = true) {
    act(() => {
      root.render(
        <DashboardSeasonCard offSeason={offSeason} leading={leading} />,
      );
    });
    return container;
  }

  it('shows the viewer’s season and the recap link, not the champion', () => {
    const card = render(base);
    expect(card.querySelector('h1')?.textContent).toBe('Your 2026 season');
    expect(card.textContent).toContain('P2 of 2');
    // The leaderboard's own names for the season board's columns.
    const labels = [...card.querySelectorAll('dt')].map((dt) => dt.textContent);
    expect(labels).toEqual(['Rank', 'Points', 'Best weekend']);
    expect(card.textContent).not.toContain('Top 5');
    expect(card.textContent).toContain('Monaco Grand Prix');
    expect(card.textContent).toContain('P1 of 2');
    const recapLink = [...card.querySelectorAll('a')].find(
      (link) => link.textContent === 'View your season recap',
    );
    expect(recapLink?.getAttribute('href')).toBe('/p/viewer/season');
    expect(card.querySelector('a[aria-label="Share on X"]')).not.toBeNull();
  });

  it('offers the standings, not a recap, to a viewer who did not play', () => {
    const card = render({ ...base, viewer: null });
    expect(card.querySelector('h1')?.textContent).toBe('2026 season');
    expect(card.textContent).toContain('Champion');
    expect(card.textContent).toContain('duels');
    expect(card.textContent).not.toContain('Points');
    expect(card.textContent).toContain('Full standings');
    expect(card.querySelector('a[aria-label="Share on X"]')).toBeNull();
  });

  it('takes the leading offset only when it leads the page', () => {
    function section(leading: boolean) {
      return render(base, leading).querySelector('section')?.className ?? '';
    }
    expect(section(true)).toContain('-mt-5');
    expect(section(false)).not.toContain('-mt-5');
  });
});
