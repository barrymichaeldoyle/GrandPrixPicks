import type { Meta, StoryObj } from '@storybook/react';

import { InlineLoader } from './InlineLoader';
import { PageLoader } from './PageLoader';

/** The loading affordances, together. */
const meta = {
  title: 'Components/Loading states',
  parameters: { layout: 'padded' },
} satisfies Meta;

export default meta;
type Story = StoryObj;

/** Section-level: a query resolving inside an already-rendered page. */
export const Inline: Story = {
  render: () => (
    <div className="rounded-xl border border-border bg-surface">
      <InlineLoader />
    </div>
  ),
};

/** Route-level: nothing on screen yet, so it owns the viewport. */
export const FullPage: Story = {
  parameters: { layout: 'fullscreen' },
  render: () => <PageLoader />,
};
