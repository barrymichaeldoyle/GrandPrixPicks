import type { Id } from '@convex-generated/dataModel';
import type { DragEndEvent } from '@dnd-kit/core';
import { closestCenter, DndContext } from '@dnd-kit/core';
import { arrayMove } from '@dnd-kit/sortable';
import { useLayoutEffect, useRef } from 'react';

import type { RosterDriver } from '@/lib/roster';
import { pickPool } from '@/lib/roster';

import { DriverPoolSection } from './DriverPool';
import { PickSlots } from './PickSlots';
import { PickStatusRow } from './PickStatusRow';
import { focusedPoolTile, focusNextPoolTile } from './poolFocus';
import { applyTop5Drop, top5DndAccessibility, useTop5Sensors } from './top5Dnd';
import { usePickHop } from './usePickHop';

/**
 * The Top 5 picker on its own: the same podium, tray and drag and drop as
 * `PredictionForm`, without a race behind it.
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
  const previousCount = useRef(picks.length);
  const pressedTile = useRef<string | null>(null);
  const { boardRef, launch } = usePickHop(picks);
  const sensors = useTop5Sensors();

  // The tile just pressed turns disabled, and so does a block just emptied:
  // either would drop focus to <body>. Picks one to four land on the next tile,
  // the fifth on the podium, and the first removal on a tile that can be picked.
  useLayoutEffect(() => {
    const previous = previousCount.current;
    previousCount.current = picks.length;
    const region = review.current;
    const pressed = pressedTile.current;
    pressedTile.current = null;
    if (previous < 5 && picks.length === 5) {
      region?.focus({ preventScroll: true });
      region?.scrollIntoView?.({ block: 'nearest' });
    } else if (previous === 5 && picks.length < 5) {
      region?.parentElement
        ?.querySelector<HTMLButtonElement>(
          '[data-testid="driver-selection"] button:enabled',
        )
        ?.focus({ preventScroll: true });
    } else if (pressed !== null && picks.length > previous) {
      focusNextPoolTile(region?.parentElement, pressed);
    }
  }, [picks.length]);

  function add(driverId: Id<'drivers'>, helmet: Element | null) {
    if (picks.length >= 5 || picks.includes(driverId)) {
      return;
    }
    pressedTile.current = focusedPoolTile();
    launch(helmet, picks.length);
    onChange([...picks, driverId]);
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

  return (
    <DndContext
      id={id}
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragEnd={handleDragEnd}
      accessibility={top5DndAccessibility(picks, driverName)}
    >
      <div>
        <div
          ref={review}
          tabIndex={-1}
          role="region"
          aria-label="Review your Top 5"
          data-testid="your-picks"
          className="scroll-mt-3 rounded-2xl"
        >
          <PickSlots
            picks={picks}
            drivers={drivers}
            boardRef={boardRef}
            onRemove={(driverId) =>
              onChange(picks.filter((pick) => pick !== driverId))
            }
            onMove={(from, to) => onChange(arrayMove(picks, from, to))}
          />
        </div>
        <DriverPoolSection
          drivers={pickPool(drivers)}
          picks={picks}
          status={<PickStatusRow pickCount={picks.length} />}
          onAddDriver={add}
        />
      </div>
    </DndContext>
  );
}
