import type { Meta, StoryObj } from '@storybook/react';

import {
  SEASON_PICKS_LOCK_AT_2027,
  SEASON_PICKS_TEAMMATES,
  SEASON_PICKS_TOP_FIVE,
  seasonGridFixture,
} from '@/storybook/seasonPicksFixtures';

import type { MySeasonPicks } from './DashboardSeasonPicksCard';
import { DashboardSeasonPicksCard } from './DashboardSeasonPicksCard';

/**
 * The dashboard's season picks card, as it renders once season picks are
 * announced (`SEASON_PICKS_ANNOUNCED_AT`). Unannounced, the dashboard never
 * mounts it.
 */
const BEFORE_LOCK = SEASON_PICKS_LOCK_AT_2027 - 30 * 86_400_000;
const AFTER_LOCK = SEASON_PICKS_LOCK_AT_2027 + 86_400_000;

const open: MySeasonPicks = {
  season: 2027,
  lockAt: SEASON_PICKS_LOCK_AT_2027,
  isLocked: false,
  picks: null,
};
const saved: MySeasonPicks = {
  ...open,
  picks: {
    topFive: SEASON_PICKS_TOP_FIVE,
    teammatePicks: SEASON_PICKS_TEAMMATES,
    submittedAt: BEFORE_LOCK,
    updatedAt: BEFORE_LOCK,
  },
};

const meta = {
  title: 'Dashboard/DashboardSeasonPicksCard',
  component: DashboardSeasonPicksCard,
  parameters: { layout: 'padded' },
  decorators: [
    (Story) => (
      <div style={{ maxWidth: 640 }}>
        <Story />
      </div>
    ),
  ],
  args: {
    seasonPicks: open,
    grid: seasonGridFixture(),
    leading: false,
    serverNow: BEFORE_LOCK,
  },
} satisfies Meta<typeof DashboardSeasonPicksCard>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Open, nothing picked yet: the invitation. "Make your season picks" opens the two steps. */
export const NotPickedYet: Story = {};

/** Saved and still open: the picks, with Edit until the lock. */
export const Saved: Story = { args: { seasonPicks: saved } };

/** After the lock: read-only, with the board linked. */
export const Locked: Story = {
  args: {
    seasonPicks: { ...saved, isLocked: true },
    serverNow: AFTER_LOCK,
  },
};
