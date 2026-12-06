import type { Announcements, ScreenReaderInstructions } from '@dnd-kit/core';
import {
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import { arrayMove, sortableKeyboardCoordinates } from '@dnd-kit/sortable';

import { DRIVER_POOL_DROPPABLE_ID, parseEmptySlotId } from './dndIds';

/**
 * The drag and drop both Top 5 pickers share: `PredictionForm` (a race
 * weekend) and `Top5Picker` (season picks and default picks).
 */

const TOP5_SIZE = 5;

/**
 * Mouse and touch are separate sensors because a finger has to share the
 * gesture with page scroll. A PointerSensor needs `touch-action: none` to
 * keep iOS from claiming the drag, which made a scroll that started on a
 * pick row reorder the list instead. Touch drags start after a short
 * press-and-hold; a swipe that moves first is left to the browser to scroll.
 */
export function useTop5Sensors() {
  return useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 8 } }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 200, tolerance: 5 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );
}

function insertAt<T>(picks: readonly T[], item: T, at: number): T[] {
  const next = [...picks];
  next.splice(at, 0, item);
  return next.slice(0, TOP5_SIZE);
}

/**
 * The picks after `activeId` is dropped on `overId`, or null when the drop
 * changes nothing. `overId` is the driver pool (remove), an empty slot (add
 * there), or a pick already in the list (move to it, or add at its place).
 */
export function applyTop5Drop<T extends string>(
  picks: readonly T[],
  activeId: T,
  overId: string | null,
): T[] | null {
  if (overId === null) {
    return null;
  }
  const inPicks = picks.includes(activeId);
  if (overId === DRIVER_POOL_DROPPABLE_ID) {
    return inPicks ? picks.filter((pick) => pick !== activeId) : null;
  }
  const emptySlot = parseEmptySlotId(overId);
  if (emptySlot !== null) {
    return !inPicks && picks.length < TOP5_SIZE
      ? insertAt(picks, activeId, Math.min(emptySlot, picks.length))
      : null;
  }
  const overIndex = picks.indexOf(overId as T);
  if (overIndex === -1) {
    return null;
  }
  if (inPicks) {
    const from = picks.indexOf(activeId);
    return from === overIndex ? null : arrayMove([...picks], from, overIndex);
  }
  return picks.length < TOP5_SIZE ? insertAt(picks, activeId, overIndex) : null;
}

/**
 * What a screen reader hears during a drag, for `DndContext`'s
 * `accessibility` prop. dnd-kit's defaults read out raw Convex ids
 * ("Draggable item j572…"); these name the driver and the position.
 */
export function top5DndAccessibility(
  picks: readonly string[],
  driverName: (driverId: string) => string,
): {
  announcements: Announcements;
  screenReaderInstructions: ScreenReaderInstructions;
} {
  function describeDropTarget(overId: string): string {
    if (overId === DRIVER_POOL_DROPPABLE_ID) {
      return 'the driver list';
    }
    const emptySlot = parseEmptySlotId(overId);
    if (emptySlot !== null) {
      return `P${emptySlot + 1}`;
    }
    const index = picks.indexOf(overId);
    return index >= 0 ? `P${index + 1}` : driverName(overId);
  }
  return {
    announcements: {
      onDragStart: ({ active }) => {
        const index = picks.indexOf(String(active.id));
        return index >= 0
          ? `Picked up ${driverName(String(active.id))}, P${index + 1}.`
          : `Picked up ${driverName(String(active.id))}.`;
      },
      onDragOver: ({ active, over }) =>
        over
          ? `${driverName(String(active.id))} is over ${describeDropTarget(String(over.id))}.`
          : `${driverName(String(active.id))} is not over a position.`,
      onDragEnd: ({ active, over }) =>
        over
          ? `${driverName(String(active.id))} dropped at ${describeDropTarget(String(over.id))}.`
          : `${driverName(String(active.id))} dropped.`,
      onDragCancel: ({ active }) =>
        `Moving ${driverName(String(active.id))} cancelled.`,
    },
    screenReaderInstructions: {
      draggable:
        'To move a pick, press space or enter, use the arrow keys, then press space or enter again to drop it. Press escape to cancel.',
    },
  };
}
