import type { Id } from '@convex-generated/dataModel';
import type { Meta, StoryObj } from '@storybook/react';

import { mockDrivers, mockViewer } from '@/storybook/fixtures';
import {
  SEASON_PICKS_LOCK_AT_2027,
  SEASON_PICKS_TEAMMATES,
  SEASON_PICKS_TOP_FIVE,
  seasonGridFixture,
} from '@/storybook/seasonPicksFixtures';

import type { SeasonPicksBoardData } from './SeasonPicksContent';
import { SeasonPicksBoard } from './SeasonPicksContent';

/**
 * The season picks board, the `/leaderboard` view that appears once season
 * picks are announced and locked.
 */
function entry(
  username: string,
  rank: number | null,
  points: number | null,
  userId: Id<'users'> = `user-${username}` as Id<'users'>,
): SeasonPicksBoardData['entries'][number] {
  return {
    userId,
    username,
    avatarUrl: null,
    rank,
    topFive:
      rank === 1
        ? [
            mockDrivers.VER._id,
            mockDrivers.NOR._id,
            mockDrivers.LEC._id,
            mockDrivers.RUS._id,
            mockDrivers.PIA._id,
          ]
        : SEASON_PICKS_TOP_FIVE,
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

const asItStands: SeasonPicksBoardData = {
  season: 2027,
  lockAt: SEASON_PICKS_LOCK_AT_2027,
  isLocked: true,
  hasResults: true,
  isFinal: false,
  roundsScored: 6,
  roundsTotal: 24,
  entries: [
    entry('OvercutKing', 1, 22),
    entry(mockViewer.username, 2, 17, mockViewer._id),
    entry('ApexPredator', 2, 17),
    entry('LateBraker', 4, 9),
  ],
};

const meta = {
  title: 'Leaderboard/SeasonPicksBoard',
  component: SeasonPicksBoard,
  parameters: { layout: 'padded' },
  args: {
    board: asItStands,
    grid: seasonGridFixture(),
    viewerId: mockViewer._id,
  },
} satisfies Meta<typeof SeasonPicksBoard>;

export default meta;
type Story = StoryObj<typeof meta>;

export const AsItStands: Story = {};

/** Locked, no result yet: everyone's picks, no points. */
export const BeforeTheFirstRace: Story = {
  args: {
    board: {
      ...asItStands,
      hasResults: false,
      roundsScored: 0,
      entries: asItStands.entries.map((row) => ({
        ...row,
        rank: null,
        score: null,
      })),
    },
  },
};

export const Final: Story = {
  args: { board: { ...asItStands, isFinal: true, roundsScored: 24 } },
};
