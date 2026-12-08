import type { Meta, StoryObj } from '@storybook/react';

import { fakeId } from '@/storybook/fixtures';
import { DashboardSeasonCard } from './DashboardSeasonCard';
import type { OffSeasonRecap } from './DashboardSeasonCard';

const champion = {
  userId: fakeId<'users'>('champion'),
  username: 'OvercutKing',
};

function offSeason(overrides: Partial<OffSeasonRecap> = {}): OffSeasonRecap {
  return {
    season: 2026,
    champions: [champion],
    viewer: {
      username: 'you',
      points: 412,
      rank: 7,
      players: 46,
      bestWeekend: {
        raceSlug: 'monaco-2026',
        raceName: 'Monaco Grand Prix',
        round: 8,
        points: 47,
        rank: 2,
        players: 46,
      },
    },
    ...overrides,
  };
}

const meta = {
  title: 'Dashboard/DashboardSeasonCard',
  component: DashboardSeasonCard,
  parameters: { layout: 'padded' },
  // The dashboard's centre column at its desktop width.
  decorators: [
    (Story) => (
      <div style={{ maxWidth: 640 }}>
        <Story />
      </div>
    ),
  ],
  args: { offSeason: offSeason(), leading: false },
} satisfies Meta<typeof DashboardSeasonCard>;

export default meta;
type Story = StoryObj<typeof meta>;

export const AfterTheFinale: Story = {};

/** Signed up after the finale, or never scored: the champion and the board. */
export const DidNotPlay: Story = {
  args: { offSeason: offSeason({ viewer: null }) },
};

/** Level on points at the top of the season board, seen by a non-player. */
export const JointChampions: Story = {
  args: {
    offSeason: offSeason({
      champions: [
        champion,
        { userId: fakeId<'users'>('level'), username: 'ApexPredator' },
      ],
      viewer: null,
    }),
  },
};
