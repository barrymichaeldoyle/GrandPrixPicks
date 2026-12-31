import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

import { LeaderboardBoard } from './board';

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children }: { children?: ReactNode }) => <a>{children}</a>,
}));

describe('LeaderboardBoard', () => {
  it('shows one combined points total without mode breakdown columns', () => {
    const html = renderToStaticMarkup(
      <LeaderboardBoard
        entries={[
          {
            rank: 1,
            userId: 'user-1',
            username: 'pole-sitter',
            displayName: 'Pole Sitter',
            points: 317,
          },
          {
            rank: 2,
            userId: 'user-2',
            username: 'late-braker',
            displayName: 'Late Braker',
            points: 282,
          },
          {
            rank: 3,
            userId: 'user-3',
            username: 'apex-hunter',
            displayName: 'Apex Hunter',
            points: 275,
          },
          {
            rank: 4,
            userId: 'user-4',
            username: 'tyre-whisperer',
            displayName: 'Tyre Whisperer',
            points: 272,
          },
        ]}
      />,
    );

    expect(html).toContain('317');
    expect(html).toContain('Pole Sitter');
    expect(html).toContain('Late Braker');
    expect(html).not.toContain('pole-sitter');
    expect(html).not.toContain('Top 5');
    expect(html).not.toContain('H2H');
    expect(html).not.toContain('Accuracy');
  });

  it('falls back to username when the entry has no display name', () => {
    const html = renderToStaticMarkup(
      <LeaderboardBoard
        entries={[
          {
            rank: 1,
            userId: 'user-1',
            username: 'pole-sitter',
            points: 317,
          },
        ]}
      />,
    );

    expect(html).toContain('pole-sitter');
  });

  function players(count: number, viewerAt: number) {
    return Array.from({ length: count }, (_, index) => ({
      rank: index + 1,
      userId: `user-${index}`,
      username: `player-${index}`,
      points: 1000 - index,
      isViewer: index === viewerAt,
    }));
  }

  it('gives the first page cars, and every later lane but yours a helmet', () => {
    const html = renderToStaticMarkup(
      <LeaderboardBoard entries={players(60, 55)} />,
    );
    expect(html.match(/data-dense/g)).toHaveLength(9);
    // Yours twice: in place, and pinned above.
    expect(html.match(/data-viewer/g)).toHaveLength(2);
  });

  it('pins your lane only when it is far down or not loaded', () => {
    const near = renderToStaticMarkup(
      <LeaderboardBoard entries={players(20, 2)} />,
    );
    expect(near.match(/data-viewer/g)).toHaveLength(1);
    const missing = renderToStaticMarkup(
      <LeaderboardBoard
        entries={players(20, -1)}
        viewerEntry={{ rank: 88, userId: 'me', username: 'me', points: 4 }}
      />,
    );
    expect(missing).toContain('88');
    expect(missing.match(/data-viewer/g)).toHaveLength(1);
  });
});
