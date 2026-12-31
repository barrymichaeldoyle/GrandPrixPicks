import type { Id } from '@convex-generated/dataModel';
import { useDroppable } from '@dnd-kit/core';
import {
  horizontalListSortingStrategy,
  SortableContext,
  useSortable,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import type { KeyboardEvent, RefObject } from 'react';
import { useEffect, useRef } from 'react';

import { Podium } from '@/components/night/Podium';
import { PodiumSlot } from '@/components/night/PodiumSlot';
import type { RosterDriver } from '@/lib/roster';
import { isRacing } from '@/lib/roster';

import { emptySlotId } from './dndIds';

const SLOTS = 5;

/**
 * The Top 5 as five podium blocks: tap one to take its driver off, drag it
 * sideways (or use the arrow keys) to move it. Shared by `PredictionForm` and
 * `Top5Picker`; both sit it above the tray of helmets in `DriverPool.tsx`.
 */
export function PickSlots({
  picks,
  drivers,
  boardRef,
  onRemove,
  onMove,
}: {
  picks: Id<'drivers'>[];
  drivers: RosterDriver[];
  /** From `usePickHop`, which flies a tapped helmet to its block. */
  boardRef: RefObject<HTMLDivElement | null>;
  onRemove: (driverId: Id<'drivers'>) => void;
  onMove: (from: number, to: number) => void;
}) {
  // Moving a block re-inserts its DOM node, which drops keyboard focus.
  const focusAfterMove = useRef<number | null>(null);
  useEffect(() => {
    const index = focusAfterMove.current;
    if (index === null) {
      return;
    }
    focusAfterMove.current = null;
    boardRef.current
      ?.querySelector<HTMLElement>(`[data-testid="remove-pick-${index + 1}"]`)
      ?.focus({ preventScroll: true });
  }, [boardRef, picks]);

  function move(from: number, to: number) {
    if (to < 0 || to >= picks.length) {
      return;
    }
    focusAfterMove.current = to;
    onMove(from, to);
  }

  return (
    <SortableContext items={picks} strategy={horizontalListSortingStrategy}>
      <div
        ref={boardRef}
        role="group"
        aria-label="Your Top 5"
        data-testid="picks-list"
        className="relative z-10 mx-auto w-full max-w-[47.5rem]"
      >
        <Podium className="[&>li:has([data-dragging])]:z-10">
          {Array.from({ length: SLOTS }, (_, index) => {
            const driverId = picks[index];
            return driverId ? (
              <SortablePickSlot
                key={driverId}
                driverId={driverId}
                driver={drivers.find((entry) => entry._id === driverId)}
                index={index}
                onRemove={onRemove}
                onMove={move}
              />
            ) : (
              <EmptyPickSlot
                key={emptySlotId(index)}
                index={index}
                next={index === picks.length}
              />
            );
          })}
        </Podium>
      </div>
    </SortableContext>
  );
}

function SortablePickSlot({
  driverId,
  driver,
  index,
  onRemove,
  onMove,
}: {
  driverId: Id<'drivers'>;
  /** Missing only until the full roster loads: the pick still holds its block. */
  driver: RosterDriver | undefined;
  index: number;
  onRemove: (driverId: Id<'drivers'>) => void;
  onMove: (from: number, to: number) => void;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: driverId });
  const position = index + 1;
  const out = driver !== undefined && !isRacing(driver);

  function handleKeyDown(event: KeyboardEvent) {
    const step =
      event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0;
    if (step !== 0) {
      event.preventDefault();
      onMove(index, index + step);
    }
  }

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      data-testid={`picked-driver-${position}`}
      data-dragging={isDragging || undefined}
      className="group relative"
    >
      {/* Mouse and touch start a drag; the keyboard has the arrow keys, because
          dnd-kit's keyboard sensor swallows the Enter that removes a pick. No
          `touch-action: none`: a swipe that starts here scrolls the page, and
          a drag starts on press and hold. */}
      <button
        type="button"
        aria-describedby={attributes['aria-describedby']}
        onMouseDown={(event) => listeners?.onMouseDown?.(event)}
        onTouchStart={(event) => listeners?.onTouchStart?.(event)}
        onKeyDown={handleKeyDown}
        onClick={() => onRemove(driverId)}
        data-testid={`remove-pick-${position}`}
        className={`block w-full cursor-grab touch-manipulation rounded-xl transition-[scale,rotate] duration-150 select-none [-webkit-touch-callout:none] active:scale-95 active:cursor-grabbing ${
          isDragging ? '-rotate-3' : ''
        }`}
      >
        <PodiumSlot
          position={position}
          driver={{
            code: driver?.code ?? '?',
            team: driver?.team,
            nationality: driver?.nationality,
          }}
          mood={out ? 'sad' : undefined}
        />
        <span className="sr-only">
          {`, ${driver?.displayName ?? 'Driver'}. Remove`}
        </span>
      </button>
      {out ? (
        // The pick stays the player's: it keeps its block and says so, and
        // swapping it out is an ordinary edit.
        <span
          className="night-chip pointer-events-none absolute inset-x-0 bottom-3 mx-auto w-fit bg-result-miss! px-1.5 text-xs text-ink!"
          data-testid={`pick-not-racing-${driver.code}`}
        >
          Out
          <span className="sr-only">, not racing this round</span>
        </span>
      ) : null}
    </div>
  );
}

/**
 * Takes a driver dropped from the tray. Not a tab stop: a keyboard player picks
 * from the tray, and focus moves along it after each pick.
 */
function EmptyPickSlot({ index, next }: { index: number; next: boolean }) {
  const { setNodeRef, isOver } = useDroppable({ id: emptySlotId(index) });
  return (
    <div ref={setNodeRef}>
      <PodiumSlot position={index + 1} next={next || isOver} />
      <span className="sr-only">empty</span>
    </div>
  );
}
