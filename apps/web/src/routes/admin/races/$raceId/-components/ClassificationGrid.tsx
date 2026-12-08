import type { api } from '@convex-generated/api';
import type { Id } from '@convex-generated/dataModel';
import type { DriverStatus } from '@grandprixpicks/shared/driverStatus';
import type { DragEndEvent, DragStartEvent } from '@dnd-kit/core';
import {
  DndContext,
  PointerSensor,
  pointerWithin,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import type { FunctionReturnType } from 'convex/server';
import { useState } from 'react';

import { parseLaneId } from './laneUtils';
import { PositionLane } from './PositionLane';

/**
 * One lane per finishing position. Type to fill a lane; drag a driver's grip
 * onto another lane to move them there.
 */
export function ClassificationGrid({
  driverCount,
  selectedDrivers,
  drivers,
  setPosition,
  onMove,
  driverStatuses,
  setDriverStatus,
  registerLaneInput,
}: {
  driverCount: number;
  /** Per-position driver selection; null = empty slot. */
  selectedDrivers: (Id<'drivers'> | null)[];
  drivers: FunctionReturnType<typeof api.drivers.listDrivers>;
  setPosition: (index: number, driverId: Id<'drivers'> | null) => void;
  onMove: (oldIndex: number, newIndex: number) => void;
  driverStatuses: Record<string, DriverStatus>;
  setDriverStatus: (
    driverId: Id<'drivers'>,
    status: DriverStatus | null,
  ) => void;
  registerLaneInput: (index: number, el: HTMLInputElement | null) => void;
}) {
  const [activeDriverId, setActiveDriverId] = useState<string | null>(null);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
  );
  function handleDragStart(event: DragStartEvent) {
    setActiveDriverId(String(event.active.id));
  }
  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    setActiveDriverId(null);
    if (over == null) {
      return;
    }
    const newIndex = parseLaneId(String(over.id));
    if (newIndex == null) {
      return;
    }
    const driverId = active.id as Id<'drivers'>;
    const oldIndex = selectedDrivers.indexOf(driverId);
    if (oldIndex === -1 || oldIndex === newIndex) {
      return;
    }

    onMove(oldIndex, newIndex);
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={pointerWithin}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
    >
      <div className="mb-6 space-y-2">
        {Array.from({ length: driverCount }).map((_, index) => {
          const driverId = selectedDrivers[index] ?? null;
          const excludedIds = selectedDrivers.filter(
            (id, j) => id != null && j !== index,
          ) as Id<'drivers'>[];

          return (
            <PositionLane
              key={`lane-${index}`}
              index={index}
              driverId={driverId}
              excludedIds={excludedIds}
              drivers={drivers}
              setPosition={setPosition}
              driverStatuses={driverStatuses}
              setDriverStatus={setDriverStatus}
              activeDriverId={activeDriverId}
              registerInput={(el) => registerLaneInput(index, el)}
            />
          );
        })}
      </div>
    </DndContext>
  );
}
