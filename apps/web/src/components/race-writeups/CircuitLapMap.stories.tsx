import type { Meta, StoryObj } from '@storybook/react-vite';

import { getCircuitLap } from '@grandprixpicks/shared/circuitLaps';

import { CircuitLapMap } from './CircuitLapMap';

const meta = {
  title: 'Race write-ups/CircuitLapMap',
  component: CircuitLapMap,
  parameters: { layout: 'fullscreen' },
  decorators: [
    (Story) => (
      <div className="bg-page p-6">
        <div className="max-w-3xl">
          <Story />
        </div>
      </div>
    ),
  ],
} satisfies Meta<typeof CircuitLapMap>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Round 1 of 2027. */
export const Sakhir: Story = {
  args: {
    lap: getCircuitLap('sakhir')!,
    circuitName: 'Sakhir',
    corners: [
      ['1', 'Turn 1'],
      ['4', 'Turn 4'],
      ['10', 'Turn 10'],
    ],
  },
};

export const Lusail: Story = {
  args: { lap: getCircuitLap('lusail')!, circuitName: 'Lusail', corners: [] },
};

/** The flag moves off the inside where the corners crowd the line. */
export const LasVegas: Story = {
  args: {
    lap: getCircuitLap('las-vegas')!,
    circuitName: 'Las Vegas',
    corners: [],
  },
};

export const YasMarina: Story = {
  args: {
    lap: getCircuitLap('yas-marina')!,
    circuitName: 'Yas Marina',
    corners: [],
  },
};
