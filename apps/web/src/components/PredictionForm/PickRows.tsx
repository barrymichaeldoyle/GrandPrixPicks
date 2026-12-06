import type { Id } from '@convex-generated/dataModel';
import { useDroppable } from '@dnd-kit/core';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { m } from 'framer-motion';
import { ChevronDown, ChevronUp, X } from 'lucide-react';
import type { CSSProperties } from 'react';

import { displayTeamName } from '@/lib/display';
import type { RosterDriver } from '@/lib/roster';
import { isRacing } from '@/lib/roster';
import { teamColor, teamFillStyle } from '@/lib/teamColors';
import { Flag } from '../Flag';
import { Tooltip } from '../Tooltip';
import { emptySlotId } from './dndIds';

type Driver = RosterDriver;
/** Left-side badge (number + code) – reused so it can be wrapped as drag handle on mobile. */
function DriverPickBadge({ driver }: { driver: Driver }) {
  return (
    // The team colour fills this block: the row is a driver the player
    // picked, and a pick wears its team (see `teamFillStyle`). The number and
    // code are data, so they are mono and tabular.
    //
    // On a phone the block shrinks to a bar: beside the full name, the team
    // and the summary chip above, the number and code were a third copy of
    // who the driver is, in the width the name needs.
    <div
      className="gpp-team-fill flex h-full w-(--team-bar-width) shrink-0 items-center justify-center py-1 sm:w-14"
      style={teamFillStyle(driver.team) as React.CSSProperties}
    >
      <span className="hidden flex-col items-center gap-0.5 leading-none sm:inline-flex">
        {driver.number != null && (
          // "#16", not "16": beside the row's "P2" a bare number read as a
          // second position.
          <span className="gpp-mono text-sm font-semibold sm:text-base">
            #{driver.number}
          </span>
        )}
        <span className="gpp-mono text-xs opacity-75">{driver.code}</span>
      </span>
    </div>
  );
}

/** Sortable pick row using @dnd-kit – whole card draggable, works on touch and desktop. */
export function SortablePickRow({
  driverId,
  driver,
  index,
  picksLength,
  moveUp,
  moveDown,
  removeDriver,
}: {
  driverId: Id<'drivers'>;
  driver: Driver;
  index: number;
  picksLength: number;
  moveUp: (i: number) => void;
  moveDown: (i: number) => void;
  removeDriver: (id: Id<'drivers'>) => void;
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
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };
  return (
    <m.div
      ref={setNodeRef}
      style={style}
      layout={!isDragging}
      transition={{
        layout: { type: 'spring', stiffness: 350, damping: 30 },
      }}
      data-testid={`picked-driver-${position}`}
      className={`relative flex h-16 shrink-0 scroll-mt-[calc(var(--picks-sticky-top,var(--nav-height))+0.75rem)] items-stretch gap-0 border-b border-transparent bg-surface-muted ${isDragging ? 'z-10 opacity-60' : ''}`}
    >
      <div
        {...attributes}
        {...listeners}
        // No `touch-action: none`: a swipe here has to scroll the page. Touch
        // drags start on press-and-hold (the TouchSensor in PredictionForm),
        // and the hold must not open iOS's text selection or link callout.
        className="flex min-w-0 flex-1 cursor-grab select-none [-webkit-touch-callout:none] active:cursor-grabbing"
        // Position first: the P1-P5 column beside the list is aria-hidden, so
        // this is the only place a screen reader hears where the driver sits.
        aria-label={`P${position}, ${driver.displayName}. Drag to reorder`}
      >
        <DriverPickBadge driver={driver} />
        <div className="flex min-w-0 flex-1 flex-col justify-center gap-0 px-2 py-1.5 sm:px-3 sm:py-2">
          <div className="flex items-center gap-2">
            {driver.nationality && (
              <Flag code={driver.nationality} size="xs" className="shrink-0" />
            )}
            <span className="truncate text-sm leading-tight font-medium text-text sm:text-base">
              {driver.displayName}
            </span>
          </div>
          {!isRacing(driver) ? (
            // The driver is no longer in a car for this round, but the pick is
            // still the player's: it stays in place, in position, and says so,
            // rather than vanishing and leaving four slots where five were
            // saved. Swapping it out is then an ordinary edit.
            <span
              className="flex min-w-0 items-center gap-1.5 text-xs text-error"
              data-testid={`pick-not-racing-${driver.code}`}
            >
              <span className="truncate">Not racing this round</span>
            </span>
          ) : (
            driver.team && (
              <span
                className="flex min-w-0 items-center gap-1.5 text-xs text-text-muted"
                style={
                  {
                    '--team-colour': teamColor(driver.team),
                  } as CSSProperties
                }
              >
                <span className="gpp-team-dot" aria-hidden />
                <span className="truncate">{displayTeamName(driver.team)}</span>
              </span>
            )
          )}
        </div>
      </div>
      {/* Two stacked 32px arrows fill the 64px row exactly; 44px each made
          every row 96px tall on a phone and the list most of the screen. */}
      <div className="flex shrink-0 items-center gap-0.5 border-l border-border/50 pr-1 pl-1 sm:py-1 sm:pl-2">
        <div className="flex flex-col">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              moveUp(index);
            }}
            // `aria-disabled`, not `disabled`: moving a pick to the end disables
            // the arrow just pressed, and a disabled button drops focus to <body>.
            aria-disabled={index === 0}
            className="group flex h-8 w-11 touch-manipulation items-center justify-center rounded-sm transition-colors hover:bg-surface-hover focus-visible:ring-2 focus-visible:ring-accent/60 focus-visible:outline-none aria-disabled:cursor-default aria-disabled:hover:bg-transparent sm:h-6 sm:w-8 pointer-coarse:h-8 pointer-coarse:w-11"
            aria-label={`Move ${driver.displayName} up`}
          >
            <ChevronUp
              size={18}
              className="text-text-muted group-hover:text-text group-aria-disabled:text-text-disabled"
              aria-hidden
            />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              moveDown(index);
            }}
            // `aria-disabled`, not `disabled`: moving a pick to the end disables
            // the arrow just pressed, and a disabled button drops focus to <body>.
            aria-disabled={index >= picksLength - 1}
            className="group flex h-8 w-11 touch-manipulation items-center justify-center rounded-sm transition-colors hover:bg-surface-hover focus-visible:ring-2 focus-visible:ring-accent/60 focus-visible:outline-none aria-disabled:cursor-default aria-disabled:hover:bg-transparent sm:h-6 sm:w-8 pointer-coarse:h-8 pointer-coarse:w-11"
            aria-label={`Move ${driver.displayName} down`}
          >
            <ChevronDown
              size={18}
              className="text-text-muted group-hover:text-text group-aria-disabled:text-text-disabled"
              aria-hidden
            />
          </button>
        </div>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            removeDriver(driver._id);
          }}
          // Muted until pointed at: five amber crosses were the loudest thing in
          // the list, and amber is the colour that means something went wrong.
          className="group flex h-11 w-11 touch-manipulation items-center justify-center rounded-sm transition-colors hover:bg-error-muted focus-visible:ring-2 focus-visible:ring-accent/60 focus-visible:outline-none active:bg-error-muted sm:h-8 sm:w-8 pointer-coarse:h-11 pointer-coarse:w-11"
          aria-label={`Remove ${driver.displayName}`}
          data-testid={`remove-pick-${position}`}
        >
          <X
            size={18}
            className="text-text-muted transition-colors group-hover:text-error group-active:text-error"
            aria-hidden
          />
        </button>
      </div>
    </m.div>
  );
}

/** Empty slot that accepts drops from the driver pool (and tap to set insert-at position). */
export function EmptySlotDroppable({
  slotIndex,
  driverSlotTooltip,
}: {
  slotIndex: number;
  driverSlotTooltip: string;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: emptySlotId(slotIndex) });
  return (
    // Not a tab stop. A keyboard reader picks from the pool, and focus moves
    // through the pool on its own after each pick (`PredictionForm`), so five
    // empty slots in the tab order were five stops before the first driver,
    // each saying only where the drivers are.
    <Tooltip content={driverSlotTooltip} focusable={false}>
      <div
        ref={setNodeRef}
        className={`flex h-16 w-full shrink-0 cursor-default items-center border-b border-dashed border-border bg-surface text-left last:border-b-0 sm:cursor-help ${isOver ? 'bg-accent-muted/30' : ''}`}
      >
        <span className="flex-1 px-2 py-1.5 text-sm text-text-muted sm:px-3 sm:py-2">
          <span className="sr-only">P{slotIndex + 1}, </span>
          Select a driver
        </span>
      </div>
    </Tooltip>
  );
}

/**
 * The P1-P5 column beside the pick list. Timing-tower position labels: "P1"
 * reads as a broadcast position, a bare "1" reads as a list bullet.
 *
 * `collapseEmpty` hides the labels of unfilled positions below the wide
 * layout, for a list that only shows its empty slots there.
 */
export function PickPositionGutter({
  pickCount,
  collapseEmpty = false,
}: {
  pickCount: number;
  collapseEmpty?: boolean;
}) {
  return (
    <div className="flex shrink-0 flex-col border-r border-border bg-surface-muted/50">
      {[1, 2, 3, 4, 5].map((n) => (
        <div
          key={n}
          className={`gpp-mono h-16 w-9 shrink-0 items-center justify-center border-b border-border text-sm font-semibold text-text-muted last:border-b-0 sm:w-12 ${collapseEmpty && n > pickCount ? 'hidden @min-[875px]:flex' : 'flex'}`}
          aria-hidden
        >
          P{n}
        </div>
      ))}
    </div>
  );
}
