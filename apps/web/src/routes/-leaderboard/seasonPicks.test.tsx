import type { Id } from '@convex-generated/dataModel';
import { act } from 'react';
import type { ReactNode } from 'react';
import type { Root } from 'react-dom/client';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { seasonPicksBoardVisible } from '@/lib/seasonPicksFlag';
import {
  SEASON_PICKS_LOCK_AT_2027,
  SEASON_PICKS_TEAMMATES,
  SEASON_PICKS_TOP_FIVE,
  seasonGridFixture,
} from '@/storybook/seasonPicksFixtures';

import { timeScopeOptions } from './options';
import type { SeasonPicksBoardData } from './SeasonPicksContent';
import { SeasonPicksBoard } from './SeasonPicksContent';

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children }: { children?: ReactNode }) => <a>{children}</a>,
}));

describe('season picks on /leaderboard: the gate', () => {
  it('keeps the board switch as it was while unannounced', () => {
    expect(timeScopeOptions(false).map((option) => option.value)).toEqual([
      'weekend',
      'season',
    ]);
    expect(seasonPicksBoardVisible(false, SEASON_PICKS_LOCK_AT_2027 + 1)).toBe(
      false,
    );
  });

  it('adds the board once announced and locked, never before the lock', () => {
    expect(seasonPicksBoardVisible(true, SEASON_PICKS_LOCK_AT_2027 - 1)).toBe(
      false,
    );
    expect(seasonPicksBoardVisible(true, SEASON_PICKS_LOCK_AT_2027)).toBe(true);
    expect(timeScopeOptions(true).map((option) => option.value)).toEqual([
      'weekend',
      'season',
      'season_picks',
    ]);
  });
});

const grid = seasonGridFixture();

function entry(
  name: string,
  rank: number | null,
  points: number | null,
): SeasonPicksBoardData['entries'][number] {
  return {
    userId: `user_${name}` as Id<'users'>,
    username: name,
    avatarUrl: null,
    rank,
    topFive: SEASON_PICKS_TOP_FIVE,
    teammatePicks: SEASON_PICKS_TEAMMATES,
    score:
      points === null
        ? null
        : {
            points,
            topFivePoints: points,
            topFiveBreakdown: [],
            teammatePoints: 0,
            teammateResults: [],
          },
  };
}

const board: SeasonPicksBoardData = {
  season: 2027,
  lockAt: SEASON_PICKS_LOCK_AT_2027,
  isLocked: true,
  hasResults: true,
  isFinal: false,
  roundsScored: 3,
  roundsTotal: 24,
  entries: [entry('leader', 1, 20), entry('viewer', 2, 14)],
};

describe('SeasonPicksBoard', () => {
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

  function render(data: SeasonPicksBoardData) {
    act(() => {
      root.render(
        <SeasonPicksBoard
          board={data}
          grid={grid}
          viewerId={'user_viewer' as Id<'users'>}
        />,
      );
    });
    return container;
  }

  it('ranks players as it stands, with their Top 5 and points', () => {
    const el = render(board);
    expect(
      el.querySelector('[data-testid="season-picks-status"]')?.textContent,
    ).toBe('As it stands after 3 of 24 rounds');
    const rows = [...el.querySelectorAll('[data-testid="season-picks-entry"]')];
    expect(rows.map((row) => row.textContent)).toEqual([
      expect.stringContaining('leader'),
      expect.stringContaining('viewer'),
    ]);
    expect(rows[0]!.textContent).toContain('NOR');
    expect(rows[0]!.textContent).toContain('20');
    expect(rows[1]!.className).toContain('bg-surface-elevated');
  });

  it('shows picks without points before the first result', () => {
    const el = render({
      ...board,
      hasResults: false,
      roundsScored: 0,
      entries: [entry('leader', null, null)],
    });
    expect(
      el.querySelector('[data-testid="season-picks-status"]')?.textContent,
    ).toBe('Scored from the first 2027 race');
    expect(el.textContent).toContain('–');
  });

  it('says final once every round is scored', () => {
    const el = render({ ...board, isFinal: true, roundsScored: 24 });
    expect(
      el.querySelector('[data-testid="season-picks-status"]')?.textContent,
    ).toBe('Final');
  });

  it('has an empty state for a board nobody entered', () => {
    const el = render({ ...board, entries: [] });
    expect(
      el.querySelector('[data-testid="season-picks-board-empty"]'),
    ).not.toBeNull();
  });
});
