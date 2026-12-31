import type { ReactNode } from 'react';

import { PlayerCar } from '@/components/night/PlayerCar';

import type { CarOwner } from './useCarColors';

/** A player's car, big, parked on a stand. */
export function CarStand({
  player,
  children,
  className = '',
}: {
  player: CarOwner;
  /** Laid over the car, in its own coordinates. */
  children?: ReactNode;
  className?: string;
}) {
  return (
    <div className={`flex w-full flex-col items-center ${className}`}>
      <div className="relative z-1 -mb-[4.5%] w-[88%]">
        <PlayerCar player={player} mood="happy" />
        {children}
      </div>
      <div
        className="h-8 w-full rounded-lg border-4 border-ink bg-panel shadow-[inset_0_-6px_0_#0003]"
        aria-hidden="true"
      />
    </div>
  );
}
