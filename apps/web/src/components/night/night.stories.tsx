import type { Meta, StoryObj } from '@storybook/react';

import { CodePlate } from './CodePlate';
import { DriverHelmet } from './DriverHelmet';
import { Kerb } from './Kerb';
import { NightBackdrop } from './NightBackdrop';
import { PlayerCar } from './PlayerCar';
import { PlayerHelmet } from './PlayerHelmet';
import { Podium } from './Podium';
import { PodiumSlot } from './PodiumSlot';
import { PointsBall } from './PointsBall';
import { TeamCar } from './TeamCar';
import { Track } from './Track';
import { TrackLane } from './TrackLane';
import { trackProgress } from './trackProgress';

const meta = {
  title: 'Night/Kit',
  parameters: { layout: 'fullscreen' },
} satisfies Meta;

export default meta;
type Story = StoryObj;

const NOR = { code: 'NOR', team: 'McLaren', nationality: 'GB' };
const VER = { code: 'VER', team: 'Red Bull Racing', nationality: 'NL' };
const LEC = { code: 'LEC', team: 'Ferrari', nationality: 'MC' };
const PIA = { code: 'PIA', team: 'McLaren', nationality: 'AU' };
const RUS = { code: 'RUS', team: 'Mercedes', nationality: 'GB' };

const PLAYERS = [
  { userId: 'dominic', points: 21, carColor: 'purple', helmetColor: 'gold' },
  { userId: 'michael', points: 21, carColor: 'teal', helmetColor: 'cream' },
  { userId: 'gillian', points: 19, carColor: 'pink', helmetColor: 'purple' },
  { userId: 'barry', points: 14, carColor: 'yellow', helmetColor: 'cream' },
  { userId: 'muzzy', points: 13 },
  { userId: 'andy', points: 0 },
];

export const Drawings: Story = {
  render: () => (
    <div className="flex flex-wrap items-end gap-4 p-6">
      {(['ok', 'happy', 'sad', 'out'] as const).map((mood) => (
        <DriverHelmet
          key={mood}
          code="PIA"
          team="McLaren"
          number={81}
          mood={mood}
          className="max-w-24"
        />
      ))}
      <PlayerHelmet player={PLAYERS[0]} className="max-w-24" />
      <PlayerCar player={PLAYERS[2]} mood="happy" className="max-w-40" />
      <TeamCar team="Ferrari" className="max-w-40" />
      {(['sm', 'md', 'lg'] as const).map((size) => (
        <CodePlate key={size} code="HAM" team="Ferrari" size={size} />
      ))}
      {[5, 3, 1, 0].map((points) => (
        <PointsBall key={points} points={points} />
      ))}
    </div>
  ),
};

export const PickFive: Story = {
  render: () => (
    <Podium className="mx-auto max-w-2xl p-4 pt-24">
      <PodiumSlot position={1} driver={NOR} />
      <PodiumSlot position={2} driver={VER} />
      <PodiumSlot position={3} driver={LEC} />
      <PodiumSlot position={4} next />
      <PodiumSlot position={5} />
    </Podium>
  ),
};

export const Scored: Story = {
  render: () => (
    <Podium className="mx-auto max-w-2xl p-4">
      <PodiumSlot position={1} driver={NOR} points={5} mood="happy" />
      <PodiumSlot position={2} driver={VER} points={3} />
      <PodiumSlot position={3} driver={LEC} points={3} />
      <PodiumSlot position={4} driver={PIA} points={1} />
      <PodiumSlot position={5} driver={RUS} points={0} mood="out" />
    </Podium>
  ),
};

export const Winners: Story = {
  render: () => (
    <Podium layout="podium" className="mx-auto max-w-lg p-4 pt-20">
      <PodiumSlot position={1} driver={VER} mood="happy" />
      <PodiumSlot position={2} driver={PIA} />
      <PodiumSlot position={3} driver={RUS} />
    </Podium>
  ),
};

export const Standings: Story = {
  render: () => (
    <Track className="mx-auto max-w-3xl">
      {PLAYERS.map((player, index) => (
        <TrackLane
          key={player.userId}
          player={player}
          name={player.userId}
          rank={index === 1 ? 1 : index + 1}
          points={player.points}
          progress={trackProgress(player.points, 21)}
          isViewer={player.userId === 'barry'}
          mood={index < 3 ? 'happy' : 'ok'}
        />
      ))}
    </Track>
  ),
};

export const Backdrop: Story = {
  render: () => (
    <div className="min-h-screen">
      <NightBackdrop variant="full" />
      <Kerb className="relative mt-96" />
    </div>
  ),
};
