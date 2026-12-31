import type { Id } from '@convex-generated/dataModel';
import { useDraggable, useDroppable } from '@dnd-kit/core';
import { m } from 'framer-motion';
import type { ReactNode } from 'react';

import { displayTeamName } from '@/lib/display';
import type { RosterDriver } from '@/lib/roster';
import { teamColor, teamFillStyle } from '@/lib/teamColors';
import { DRIVER_POOL_DROPPABLE_ID } from './dndIds';

type Driver = RosterDriver;
/** "Verstappen" from "Max Verstappen", for the roster that stores no family name. */
function driverSurname(driver: Driver) {
  return driver.familyName || driver.displayName.split(' ').slice(1).join(' ');
}

/** Driver card in the pool – draggable so user can drag to picks list; tap still adds. */
function DraggableDriverCard({
  driver,
  pickedPosition,
  disabled,
  onTap,
}: {
  driver: Driver;
  /** 1-5 when this driver is already in the list, otherwise null. */
  pickedPosition: number | null;
  disabled: boolean;
  onTap: () => void;
}) {
  const { listeners, setNodeRef } = useDraggable({
    id: driver._id,
    disabled,
  });
  const picked = pickedPosition !== null;
  const surname = driverSurname(driver);
  return (
    <button
      ref={setNodeRef}
      // Drag is mouse and touch only: dnd-kit's keyboard listener calls
      // preventDefault on Enter/Space, which blocks native button activation
      // (WCAG 2.1.1). These two names match the sensors in PredictionForm.
      onMouseDown={(event) => {
        listeners?.onMouseDown?.(event);
      }}
      onTouchStart={(event) => {
        listeners?.onTouchStart?.(event);
      }}
      type="button"
      data-testid={`driver-${driver.code}`}
      onClick={(e) => {
        e.stopPropagation();
        onTap();
      }}
      disabled={disabled}
      /*
       * No `aria-label` here on purpose. It used to read "Kimi Antonelli" while
       * the card showed "ANT Antonelli", so the accessible name did not contain
       * the visible one (WCAG 2.5.3, Label in Name) and a voice-control user
       * saying "click ANT" hit nothing. The name now comes from the card's own
       * text, with the state appended below as screen-reader-only.
       */
      /*
       * Team colour is a dot next to the code until the driver is picked, then the
       * card's fill. Twenty-two saturated tiles was the loudest surface in the
       * app, so the pool stays neutral; the five a player chose light up in
       * their team's colour, which is the one thing on the grid that is
       * theirs. Text on the fill is whichever ink reads (`teamFillStyle`).
       *
       * Hover is a surface step rather than an opacity change — opacity is
       * never used to signal hover in this system.
       *
       * The two reasons a card is disabled have to look different: a driver
       * already in the list carries the position that took him out of the
       * pool, while the rest simply grey out once five slots are full. Dimming
       * both identically made a picked driver read as "unavailable for some
       * reason" against twenty-one lookalikes.
       */
      className={`flex min-h-14 w-full touch-manipulation items-center justify-start gap-2 rounded-sm border px-2 py-2.5 text-left transition-colors duration-150 ease-out select-none [-webkit-touch-callout:none] ${
        picked
          ? 'gpp-team-fill cursor-not-allowed'
          : 'border-border bg-surface-elevated hover:border-border-strong hover:bg-surface-hover disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-surface-elevated'
      }`}
      style={
        picked ? (teamFillStyle(driver.team) as React.CSSProperties) : undefined
      }
    >
      {/* Surnames lead; codes remain available for broadcast-familiar fans. */}
      <span className="flex w-full min-w-0 flex-col gap-1">
        {surname ? (
          <span
            className={`min-w-0 truncate text-sm leading-tight font-medium ${picked ? '' : 'text-text'}`}
          >
            {surname}
          </span>
        ) : null}
        {/* The position sits on the code line, not in a corner over the
            surname: an absolute corner badge covered "Verstappen" on a
            five-column grid. The code line is three characters, so it always
            has room. Dark on every team fill. */}
        <span className="flex items-center justify-between gap-2">
          <span
            className={`gpp-mono inline-flex items-center gap-1.5 text-xs leading-none ${picked ? 'opacity-75' : 'text-text-muted'}`}
          >
            {!picked && driver.team ? (
              <span
                aria-hidden
                className="size-2 rounded-full"
                style={{ backgroundColor: teamColor(driver.team) }}
              />
            ) : null}
            {/* An element, not bare text: the team dot is inserted before it when
                a pick is removed, and browser translation replaces text nodes,
                so React threw on the missing one and the page crashed. */}
            <span translate="no">{driver.code}</span>
            {driver.team ? (
              <span className="sr-only">{`, ${displayTeamName(driver.team)}`}</span>
            ) : null}
          </span>
          {picked ? (
            <span className="gpp-mono -my-0.5 shrink-0 rounded-xs bg-page px-1 py-0.5 text-xs leading-none font-semibold text-text">
              P{pickedPosition}
            </span>
          ) : null}
        </span>
        {/* `shrink-0` so the marker never eats the surname's width: the name is
            the thing being picked, and it is the one that truncates well. */}
        {'entryUnconfirmed' in driver && driver.entryUnconfirmed ? (
          <span className="shrink-0 text-xs leading-none text-text-muted">
            Unconfirmed
          </span>
        ) : null}
      </span>
      {/* Appended after the visible text so the accessible name still starts
          with what is on the card. */}
      {picked ? (
        <span className="sr-only">already picked</span>
      ) : disabled ? (
        <span className="sr-only">
          unavailable, five drivers already picked
        </span>
      ) : null}
    </button>
  );
}

/** Wrapper that makes the driver grid a drop target (drop a pick here to remove). */
function DriverPoolDroppable({ children }: { children: React.ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({
    id: DRIVER_POOL_DROPPABLE_ID,
  });
  return (
    <div
      ref={setNodeRef}
      // Columns follow the form's own width (container), not the viewport —
      // the dashboard center rail is ~640px wide while the viewport is `lg`,
      // and viewport breakpoints left a 4-col grid crushed into ~280px.
      className={`grid grid-cols-2 gap-2 @min-[480px]:grid-cols-3 @min-[640px]:grid-cols-4 @min-[875px]:grid-cols-5 ${isOver ? 'rounded-lg bg-accent-muted/20' : ''}`}
      data-testid="driver-selection"
    >
      {children}
    </div>
  );
}

/** The right-hand (or, on the landing stack, upper) column of pickable drivers. */
export function DriverPoolSection({
  drivers,
  picks,
  mobileActionFirst,
  summary,
  pickStatus,
  onAddDriver,
}: {
  /** The racing subset, in the order to show it. */
  drivers: Driver[];
  picks: Id<'drivers'>[];
  mobileActionFirst: boolean;
  /** Sticky pick summary; inside this column so it unpins where the pool ends. */
  summary?: ReactNode;
  /** Shown beside the label when the side-by-side layout moves it up here. */
  pickStatus: ReactNode;
  onAddDriver: (driverId: Id<'drivers'>) => void;
}) {
  // Stacked, a full set leaves nothing to tap here: seventeen greyed cards
  // and five repeats of the list. The pool steps aside until a pick is
  // removed, and the list's status says how to get it back. Side by side it
  // stays, because there it costs no scrolling.
  const full = picks.length >= 5;
  return (
    <div
      className={`${mobileActionFirst ? 'order-1 @min-[875px]:order-2' : ''} ${full ? '@max-[875px]:hidden' : ''} @min-[875px]:min-w-0 @min-[875px]:flex-1`}
      data-testid="driver-pool"
    >
      {/* The label only earns its line in the side-by-side layout, where
          it names the right-hand column against "Your picks". Stacked it
          just repeats the section heading, so it stays sr-only then. */}
      <div className="mb-0 flex flex-wrap items-baseline gap-x-3 gap-y-1 @min-[875px]:mb-3">
        <h3 className="text-lg font-semibold text-text">
          <span className="sr-only @min-[875px]:not-sr-only">
            Select drivers
          </span>
        </h3>
        {pickStatus ? (
          <div className="hidden items-baseline gap-x-3 @min-[875px]:flex">
            {pickStatus}
          </div>
        ) : null}
      </div>
      {summary}
      {mobileActionFirst ? (
        /* Sentences are inline-block so the line breaks between them
           rather than mid-sentence, and stays on one line when it fits. */
        <p className="mb-3 text-sm text-text-muted @min-[875px]:hidden">
          <span className="inline-block">Tap drivers in finishing order.</span>{' '}
          <span className="inline-block">You can reorder later.</span>
        </p>
      ) : null}
      <DriverPoolDroppable>
        {drivers.map((driver) => {
          const pickedIndex = picks.indexOf(driver._id);
          const isPicked = pickedIndex !== -1;
          return (
            <m.div
              key={driver._id}
              layout
              initial={false}
              tabIndex={-1}
              transition={{
                type: 'spring',
                stiffness: 500,
                damping: 30,
              }}
            >
              <DraggableDriverCard
                driver={driver}
                pickedPosition={isPicked ? pickedIndex + 1 : null}
                disabled={isPicked || picks.length >= 5}
                onTap={() => onAddDriver(driver._id)}
              />
            </m.div>
          );
        })}
      </DriverPoolDroppable>
    </div>
  );
}
