import type { Id } from '@convex-generated/dataModel';
import type { DragEndEvent } from '@dnd-kit/core';
import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';

import type { RosterDriver } from '@/lib/roster';
import { pickPool } from '@/lib/roster';
import {
  DRIVER_POOL_DROPPABLE_ID,
  emptySlotId,
  parseEmptySlotId,
} from './dndIds';
import { DriverPoolSection } from './DriverPool';
import { EmptySlotDroppable, SortablePickRow } from './PickRows';
import { PicksListHeader } from './PicksListHeader';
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
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 8 } }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 200, tolerance: 5 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );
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
    if (!over) {
      return;
    }
    const activeId = String(active.id) as Id<'drivers'>;
    const overId = String(over.id);
    const inPicks = picks.includes(activeId);
    if (overId === DRIVER_POOL_DROPPABLE_ID) {
      if (inPicks) {
        remove(activeId);
      }
      return;
    }
    const emptySlot = parseEmptySlotId(overId);
    if (emptySlot !== null) {
      if (!inPicks) {
        add(activeId, Math.min(emptySlot, picks.length));
      }
      return;
    }
    const overIndex = picks.indexOf(overId as Id<'drivers'>);
    if (overIndex === -1) {
      return;
    }
    if (inPicks) {
      move(picks.indexOf(activeId), overIndex);
    } else {
      add(activeId, overIndex);
    }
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
    >
      <div className="@container">
        <div className="flex flex-col gap-4 sm:gap-6 @min-[875px]:flex-row @min-[875px]:items-start @min-[875px]:gap-8">
          <div
            data-testid="your-picks"
            className="@min-[875px]:w-[min(100%,380px)] @min-[875px]:min-w-0 @min-[875px]:shrink-0"
          >
            <PicksListHeader
              hidePicksHeading={false}
              pickCount={picks.length}
              pickStatus={pickStatus}
              inlineSaveStatus={null}
            />
            <div className="flex overflow-hidden rounded-xl border border-border bg-surface">
              <div className="flex shrink-0 flex-col border-r border-border bg-surface-muted/50">
                {[1, 2, 3, 4, 5].map((n) => (
                  <div
                    key={n}
                    className="gpp-mono flex h-16 w-9 shrink-0 items-center justify-center border-b border-border text-sm font-semibold text-text-muted last:border-b-0 sm:w-12"
                    aria-hidden
                  >
                    P{n}
                  </div>
                ))}
              </div>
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
            mobileActionFirst={false}
            pickStatus={null}
            onAddDriver={(driverId) => add(driverId)}
          />
        </div>
      </div>
    </DndContext>
  );
}
