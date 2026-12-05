import type { Meta, StoryObj } from '@storybook/react';

import { SessionSection } from '@/components/RaceScoreCard/SessionSection';
import type { SessionCardData } from '@/components/RaceScoreCard/types';
import { mockDrivers } from '@/storybook/fixtures';

import { DefaultPicksLabel } from './DefaultPicksLabel';

/**
 * The label on picks a session's lock wrote from the player's default picks.
 * Not behind the announcement flag: it shows wherever such a pick exists, and
 * none exists before 2027.
 */
const meta = {
  title: 'Season picks/DefaultPicksLabel',
  component: DefaultPicksLabel,
  parameters: { layout: 'padded' },
} satisfies Meta<typeof DefaultPicksLabel>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Label: Story = {};

const session: SessionCardData = {
  picks: (['NOR', 'VER', 'LEC', 'PIA', 'RUS'] as const).map((code) => ({
    driverId: mockDrivers[code]._id,
    code,
    displayName: mockDrivers[code].displayName,
    team: mockDrivers[code].team,
    number: mockDrivers[code].number,
    nationality: mockDrivers[code].nationality,
  })),
  points: null,
  breakdown: null,
  actualTop5: null,
  fullClassification: null,
  isHidden: false,
  isLocked: true,
  hasResults: false,
  isDefault: true,
};

/** On a race page's score card, for a locked session filled from defaults. */
export const OnAScoreCard: Story = {
  render: () => (
    <div style={{ maxWidth: 560 }}>
      <SessionSection
        sessionType="quali"
        sessionData={session}
        variant="compact"
      />
    </div>
  ),
};
