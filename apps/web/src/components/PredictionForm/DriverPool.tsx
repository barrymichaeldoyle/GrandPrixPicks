import type { Id } from '@convex-generated/dataModel';
import { useDraggable, useDroppable } from '@dnd-kit/core';
import { CSS } from '@dnd-kit/utilities';
import type { ReactNode } from 'react';

import { Flag } from '@/components/Flag';
import { DriverHelmet } from '@/components/night/DriverHelmet';
import { plateStyle } from '@/components/night/plateStyle';
import { displayTeamName } from '@/lib/display';
import type { RosterDriver } from '@/lib/roster';

import { DRIVER_POOL_DROPPABLE_ID } from './dndIds';

type Driver = RosterDriver;

function isUnconfirmed(driver: Driver) {
  return 'entryUnconfirmed' in driver && Boolean(driver.entryUnconfirmed);
}

/** One helmet in the tray: tap to pick, or drag to a block. */
function DriverTile({
  driver,
  position,
  disabled,
  onTap,
}: {
  driver: Driver;
  /** The slot they are in, 1 to 5, once picked. */
  position?: number;
  disabled: boolean;
  onTap: (helmet: Element | null) => void;
}) {
  const picked = position !== undefined;
  const { listeners, setNodeRef, transform, isDragging } = useDraggable({
    // On the podium the driver's id belongs to their block. Sharing it moved
    // this faded tile along with the block being dragged.
    id: picked ? `used:${driver._id}` : driver._id,
    disabled,
  });
  return (
    <button
      ref={setNodeRef}
      // Drag is mouse and touch only: dnd-kit's keyboard listener calls
      // preventDefault on Enter/Space, which blocks native button activation
      // (WCAG 2.1.1). These two names match the sensors in `top5Dnd`.
      onMouseDown={(event) => {
        listeners?.onMouseDown?.(event);
      }}
      onTouchStart={(event) => {
        listeners?.onTouchStart?.(event);
      }}
      type="button"
      data-testid={`driver-${driver.code}`}
      title={driver.displayName}
      onClick={(event) => {
        event.stopPropagation();
        onTap(event.currentTarget.querySelector('.night-svg'));
      }}
      disabled={disabled}
      style={{
        ...plateStyle(driver.team),
        transform: CSS.Translate.toString(transform),
      }}
      className={`relative block w-full touch-manipulation rounded-md transition-[scale,opacity] duration-150 select-none [-webkit-touch-callout:none] enabled:hover:-translate-y-0.5 enabled:active:scale-90 disabled:cursor-not-allowed ${
        picked ? 'opacity-20' : disabled ? 'opacity-55' : ''
      } ${isDragging ? 'z-20' : ''}`}
    >
      <span className="relative -mb-[9px] ml-[3px] block w-[56%]">
        <DriverHelmet code={driver.code} team={driver.team} blink={false} />
      </span>
      {driver.nationality ? (
        <span className="absolute top-1.5 right-0.5">
          <Flag code={driver.nationality} size="sm" />
        </span>
      ) : null}
      {/*
       * No `aria-label`: the name is the card's own text, so it contains the
       * code a voice-control user reads off it (WCAG 2.5.3).
       *
       * The code is an element with `translate="no"`: browser translation
       * replaces text nodes, and React throws when it moves one it lost.
       */}
      <span
        translate="no"
        className="relative block rounded-[11px] border border-ink bg-(--plate-fill) pt-1.5 pb-2 text-base leading-none font-black tracking-tight text-(--plate-ink) shadow-[inset_0_-4px_0_#0003] @min-[860px]:text-2xl @min-[21rem]:text-[1.25rem]"
      >
        {driver.code}
      </span>
      <span className="sr-only">
        {`, ${driver.displayName}${driver.team ? `, ${displayTeamName(driver.team)}` : ''}`}
      </span>
      {isUnconfirmed(driver) ? (
        <span className="night-chip absolute top-0 left-0 z-1 bg-text! px-1 text-xs text-ink!">
          ?<span className="sr-only">Entry not confirmed</span>
        </span>
      ) : null}
      {picked ? (
        <span className="sr-only">{`, P${position}, already picked`}</span>
      ) : disabled ? (
        <span className="sr-only">
          , unavailable, five drivers already picked
        </span>
      ) : null}
    </button>
  );
}

/** The whole grid as a tray of helmets: six to a row until eleven fit at full size. */
export function DriverPoolSection({
  drivers,
  picks,
  status,
  onAddDriver,
}: {
  /** The racing subset, in the order to show it. */
  drivers: Driver[];
  picks: Id<'drivers'>[];
  /** The row between the podium and the tray. */
  status?: ReactNode;
  /** `helmet` is the tapped drawing, for `usePickHop`. */
  onAddDriver: (driverId: Id<'drivers'>, helmet: Element | null) => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: DRIVER_POOL_DROPPABLE_ID });
  const full = picks.length >= 5;
  return (
    <div data-testid="driver-pool" className="@container">
      <h3 className="sr-only">Select drivers</h3>
      {status}
      <div
        // Also a drop target: a pick dropped back here is removed.
        ref={setNodeRef}
        data-testid="driver-selection"
        className={`mx-auto flex w-full max-w-lg flex-wrap justify-center gap-x-1 gap-y-1.5 rounded-xl @min-[860px]:max-w-[58rem] ${
          isOver ? 'bg-panel' : ''
        }`}
      >
        {drivers.map((driver) => {
          const index = picks.indexOf(driver._id);
          const picked = index !== -1;
          return (
            <div
              key={driver._id}
              className="w-[calc((100%-1.25rem)/6)] @min-[860px]:w-[calc((100%-2.5rem)/11)]"
            >
              <DriverTile
                driver={driver}
                position={picked ? index + 1 : undefined}
                disabled={picked || full}
                onTap={(helmet) => onAddDriver(driver._id, helmet)}
              />
            </div>
          );
        })}
      </div>
      {drivers.some(isUnconfirmed) ? (
        <p className="mt-3 text-center text-sm text-text-muted">
          ? Entry not confirmed
        </p>
      ) : null}
    </div>
  );
}
