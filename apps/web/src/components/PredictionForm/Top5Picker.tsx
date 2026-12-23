import type { Id } from '@convex-generated/dataModel';
import type { DragEndEvent } from '@dnd-kit/core';
import { closestCenter, DndContext } from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';

import { useRef, useLayoutEffect } from 'react';
import { MobilePickSummary } from './MobilePickSummary';
import type { RosterDriver } from '@/lib/roster';
import { pickPool } from '@/lib/roster';
import { emptySlotId } from './dndIds';
import { DriverPoolSection } from './DriverPool';
import {
  EmptySlotDroppable,
  PickPositionGutter,
  SortablePickRow,
} from './PickRows';
import { PicksListHeader } from './PicksListHeader';
import { applyTop5Drop, top5DndAccessibility, useTop5Sensors } from './top5Dnd';
import { useDriverSlotTooltip } from './useDriverSlotTooltip';

/**
 * The Top 5 picker on its own: the same pick list, driver pool and drag and
 * drop as `PredictionForm`, without a race behind it.
 *
 * `PredictionForm` is bound to one race weekend (its lock, its cascade, its
 * draft on this device, the save mutation and its analytics). Season picks and
 * default picks are a Top 5 with none of that, saved by their own parent, so
 * they use the form's parts through this controlled shell rather than a
 * second picker.
 */
export function Top5Picker({
  id,
  drivers,
  picks,
  onChange,
}: {
  /** Unique per mounted picker: dnd-kit's accessibility ids derive from it. */
  id: string;
  drivers: RosterDriver[];
  picks: Id<'drivers'>[];
  onChange: (picks: Id<'drivers'>[]) => void;
}) {
  const review = useRef<HTMLDivElement>(null);
  const reviewId = id + '-review';
  const pickedDrivers = picks.flatMap(
    (pick) => drivers.find((driver) => driver._id === pick) ?? [],
  );
  const previousCount = useRef(picks.length);

  function showOrder(position?: number) {
    const list = review.current;
    if (!list) {
      return;
    }
    const row = position
      ? list.querySelector<HTMLElement>(
          `[data-testid="picked-driver-${position}"]`,
        )
      : null;
    (row ?? list).scrollIntoView?.({ block: 'start' });
    (
      row?.querySelector<HTMLElement>(
        '[aria-roledescription="sortable"], [data-testid^="remove-pick-"]',
      ) ?? list
    ).focus({
      preventScroll: true,
    });
  }

  // The stacked pool disappears at five. Keep focus in the editor and
  // bring the order into view even when the last pick was far down the grid.
  useLayoutEffect(() => {
    const previous = previousCount.current;
    previousCount.current = picks.length;
    const columns = review.current?.parentElement;
    if (!columns || columns.clientWidth >= 875) {
      return;
    }
    if (previous < 5 && picks.length === 5) {
      showOrder();
    } else if (previous === 5 && picks.length < 5) {
      const pool = columns.querySelector<HTMLElement>(
        '[data-testid="driver-pool"]',
      );
      pool?.scrollIntoView?.({ block: 'start' });
      pool
        ?.querySelector<HTMLButtonElement>(
          '[data-testid="driver-selection"] button:enabled',
        )
        ?.focus({ preventScroll: true });
    }
  }, [picks.length]);

  const sensors = useTop5Sensors();
  const driverSlotTooltip = useDriverSlotTooltip(false);

  function add(driverId: Id<'drivers'>, at = picks.length) {
    if (picks.length >= 5 || picks.includes(driverId)) {
      return;
    }
    const next = [...picks];
    next.splice(at, 0, driverId);
    onChange(next.slice(0, 5));
  }

  function remove(driverId: Id<'drivers'>) {
    onChange(picks.filter((pick) => pick !== driverId));
  }

  function move(from: number, to: number) {
    if (to < 0 || to >= picks.length) {
      return;
    }
    onChange(arrayMove(picks, from, to));
  }

  function handleDragEnd({ active, over }: DragEndEvent) {
    const next = applyTop5Drop(
      picks,
      String(active.id) as Id<'drivers'>,
      over ? String(over.id) : null,
    );
    if (next !== null) {
      onChange(next);
    }
  }

  function driverName(driverId: string): string {
    return (
      drivers.find((driver) => driver._id === driverId)?.displayName ?? 'Driver'
    );
  }

  const pickStatus = (
    <span className="text-sm font-normal text-text-muted" aria-live="polite">
      {picks.length >= 5
        ? 'Remove a pick to change'
        : `${5 - picks.length} left`}
    </span>
  );

  return (
    <DndContext
      id={id}
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragEnd={handleDragEnd}
      accessibility={top5DndAccessibility(picks, driverName)}
    >
      <div className="@container">
        <div className="flex flex-col gap-4 sm:gap-6 @min-[875px]:flex-row @min-[875px]:items-start @min-[875px]:gap-8">
          <div
            ref={review}
            id={reviewId}
            tabIndex={-1}
            role="region"
            aria-label="Review your Top 5"
            data-testid="your-picks"
            className="order-2 scroll-mt-3 @min-[875px]:order-1 @min-[875px]:w-[min(100%,380px)] @min-[875px]:min-w-0 @min-[875px]:shrink-0"
          >
            <PicksListHeader
              hidePicksHeading={false}
              showTapHint={false}
              pickCount={picks.length}
              pickStatus={pickStatus}
              inlineSaveStatus={null}
            />
            <div className="flex overflow-hidden rounded-sm border border-border bg-surface">
              <PickPositionGutter pickCount={picks.length} />
              <SortableContext
                items={picks}
                strategy={verticalListSortingStrategy}
              >
                <div
                  role="group"
                  aria-label="Your Top 5"
                  className="flex min-w-0 flex-1 flex-col"
                >
                  {picks.map((driverId, index) => {
                    const driver = drivers.find((d) => d._id === driverId);
                    return driver ? (
                      <SortablePickRow
                        key={driverId}
                        driverId={driverId}
                        driver={driver}
                        index={index}
                        picksLength={picks.length}
                        moveUp={(i) => move(i, i - 1)}
                        moveDown={(i) => move(i, i + 1)}
                        removeDriver={remove}
                      />
                    ) : null;
                  })}
                  {Array.from({ length: 5 - picks.length }).map((_, i) => (
                    <EmptySlotDroppable
                      key={emptySlotId(picks.length + i)}
                      slotIndex={picks.length + i}
                      driverSlotTooltip={driverSlotTooltip}
                    />
                  ))}
                </div>
              </SortableContext>
            </div>
          </div>
          <DriverPoolSection
            drivers={pickPool(drivers)}
            picks={picks}
            mobileActionFirst
            summary={
              <MobilePickSummary
                drivers={pickedDrivers}
                reviewId={reviewId}
                onReview={showOrder}
              />
            }
            pickStatus={null}
            onAddDriver={(driverId) => add(driverId)}
          />
        </div>
      </div>
    </DndContext>
  );
}
