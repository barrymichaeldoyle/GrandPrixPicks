import type { Meta, StoryObj } from '@storybook/react';

import {
  SEASON_PICKS_TEAMMATES,
  SEASON_PICKS_TOP_FIVE,
  seasonGridFixture,
} from '@/storybook/seasonPicksFixtures';

import type { MyDefaultPicks } from './DefaultPicksSection';
import { DefaultPicksSection } from './DefaultPicksSection';

/**
 * Default picks in `/settings`, as it renders once season picks are
 * announced. Unannounced, the settings page never mounts it.
 */
const withDefault: MyDefaultPicks = {
  season: 2027,
  appliesInSeason: true,
  defaultPicks: {
    topFive: SEASON_PICKS_TOP_FIVE,
    duels: SEASON_PICKS_TEAMMATES,
    source: 'season_picks',
    createdAt: 0,
    updatedAt: 0,
  },
};

const meta = {
  title: 'Settings/DefaultPicksSection',
  component: DefaultPicksSection,
  parameters: { layout: 'padded' },
  decorators: [
    (Story) => (
      <div style={{ maxWidth: 760 }}>
        <Story />
      </div>
    ),
  ],
  args: { defaults: withDefault, grid: seasonGridFixture() },
} satisfies Meta<typeof DefaultPicksSection>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Made from the player's season picks. "Change" opens the two steps. */
export const FromSeasonPicks: Story = {};

export const NoneYet: Story = {
  args: { defaults: { ...withDefault, defaultPicks: null } },
};
