import type { HelmetMood } from '@grandprixpicks/shared/gridArt';
import { m, useReducedMotion } from 'framer-motion';
import type { ReactNode } from 'react';

import { displayTeamName } from '@/lib/display';

import { DriverNameStack } from './DriverNameStack';
import type { H2HDriver, H2HMatchup } from './H2HMatchupGrid';
import { DriverHelmet } from './night/DriverHelmet';
import { plateStyle } from './night/plateStyle';

/**
 * How long an answered duel holds before the surface that asked it moves on:
 * long enough to see the winner grow and smile. Shared so the takeover closes
 * on the same beat wherever it was opened from.
 */
export const DUEL_CONFIRM_HOLD_MS = 620;

/**
 * One team-mate battle, asked the same way everywhere it is asked: two big
 * team-colour cards with a "vs" ball between them, one above the other on an
 * upright screen and side by side on a wide one. Tap one and it grows and
 * smiles while the other shrinks and sulks.
 *
 * `variant` only sets the size: `takeover` owns the screen, `inline` is one
 * step of a sequence inside a page.
 */
export function H2HDuelQuestion({
  matchup,
  selectedDriverId,
  topFivePositions,
  onPick,
  variant = 'inline',
  showTeam = false,
  status,
  insight,
}: {
  matchup: H2HMatchup;
  selectedDriverId?: H2HDriver['_id'];
  /** Top 5 slot (1-5) per driver, so the duel shows what you already called. */
  topFivePositions?: Record<string, number | undefined>;
  onPick: (driverId: H2HDriver['_id']) => void;
  variant?: 'inline' | 'takeover';
  /**
   * What a fan might want to know before answering, under the two panels:
   * the form guide (`H2HDuelFormGuide`). Owned by the caller because it needs
   * the race and season this question does not know about.
   */
  insight?: ReactNode;
  /**
   * Name the team above the question. The takeover's own title already carries
   * the team dot and name, so repeating it there would head one card twice.
   */
  showTeam?: boolean;
  /**
   * What the duel says about itself under the panels: the invitation to tap,
   * and what happened when you did. Owned by the caller because saving means a
   * different thing on each surface (a device draft on the landing page, a
   * Convex write from the dashboard) and said in one place because a player
   * should not be able to tell those apart.
   */
  status?: ReactNode;
}) {
  const isTakeover = variant === 'takeover';

  function moodOf(driverId: H2HDriver['_id']): HelmetMood {
    if (!selectedDriverId) {
      return 'ok';
    }
    return selectedDriverId === driverId ? 'happy' : 'sad';
  }

  return (
    <div className={isTakeover ? 'flex min-h-0 flex-1 flex-col' : ''}>
      {/* The question stays put between battles; only the two cards move. */}
      <div
        className="mb-4 shrink-0 text-center sm:mb-6"
        data-testid="h2h-duel-heading"
      >
        <h3 className="gpp-display-h2 text-text">Who finishes ahead?</h3>
        {showTeam ? (
          <p className="mt-1 text-base font-semibold text-text-muted">
            {displayTeamName(matchup.team)}
          </p>
        ) : null}
      </div>

      <div className="relative mx-auto flex w-full max-w-[47.5rem] items-stretch gap-3 px-1.5 portrait:flex-col">
        {[matchup.driver1, matchup.driver2].map((driver) => (
          <DuelPanel key={driver._id}>
            <DuelDriverButton
              driver={driver}
              selected={selectedDriverId === driver._id}
              mood={moodOf(driver._id)}
              topFivePosition={topFivePositions?.[driver._id]}
              onClick={() => onPick(driver._id)}
              tall={isTakeover}
            />
          </DuelPanel>
        ))}
        <span
          className="pointer-events-none absolute top-1/2 left-1/2 z-2 grid size-14 -translate-1/2 place-items-center rounded-full border-4 border-ink bg-button-accent text-xl font-black text-ink sm:size-18 sm:text-2xl portrait:left-[21%] portrait:sm:left-[19.3%]"
          aria-hidden="true"
        >
          vs
        </span>
      </div>

      {insight ? <div className="mt-5 shrink-0">{insight}</div> : null}

      {status !== undefined ? (
        // A flex line, not a text line, so "Saving" and "Saved" (with its icon)
        // measure the same and the caption does not jump.
        <p
          className="mt-3 flex min-h-5 shrink-0 items-center justify-center text-center text-sm text-text-muted"
          aria-live="polite"
        >
          {status}
        </p>
      ) : null}
    </div>
  );
}

const DUEL_PANEL_SPRING = {
  type: 'spring' as const,
  stiffness: 520,
  damping: 32,
  mass: 0.8,
};

/** The two cards are what change between battles, so they are what bounce. */
function DuelPanel({ children }: { children: ReactNode }) {
  const reduceMotion = useReducedMotion();

  return (
    <m.div
      data-testid="h2h-duel-panel"
      className="min-w-0 flex-1"
      initial={reduceMotion ? false : { opacity: 0, scale: 0.92, y: 8 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      transition={reduceMotion ? { duration: 0 } : DUEL_PANEL_SPRING}
    >
      {children}
    </m.div>
  );
}

/**
 * One side of a duel. Not exported: every surface that asks a duel goes
 * through `H2HDuelQuestion`, so they cannot drift apart.
 */
function DuelDriverButton({
  driver,
  selected,
  mood,
  topFivePosition,
  onClick,
  tall,
}: {
  driver: H2HDriver;
  selected: boolean;
  mood: HelmetMood;
  topFivePosition?: number;
  onClick: () => void;
  tall: boolean;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      style={plateStyle(driver.team)}
      className={`relative flex h-full w-full min-w-0 flex-col items-center justify-center gap-2 rounded-[1.75rem] border-[5px] border-ink px-2 pt-4 pb-6 text-center shadow-[inset_0_-12px_0_#0003] transition-[scale,rotate,background-color] duration-300 ease-(--ease-spring) motion-reduce:transition-none portrait:flex-row portrait:justify-start portrait:gap-4 portrait:pt-3 portrait:pr-3 portrait:pl-[6%] portrait:sm:gap-8 ${
        tall
          ? 'min-h-72 sm:min-h-96 portrait:min-h-[clamp(8.75rem,22svh,19rem)]'
          : 'min-h-64 sm:min-h-84 portrait:min-h-[clamp(8.75rem,18svh,15rem)]'
      } ${
        mood === 'happy'
          ? 'z-1 scale-104 -rotate-2 bg-(--plate-fill) text-(--plate-ink) portrait:scale-102 portrait:-rotate-1'
          : mood === 'sad'
            ? // The paint fades, never the words: fading the whole card took the
              // name under 4.5:1.
              'scale-90 bg-[color-mix(in_srgb,var(--plate-fill)_30%,var(--ink))] text-text'
            : 'bg-(--plate-fill) text-(--plate-ink) active:scale-96'
      }`}
    >
      {/*
       * No `aria-label`: the name is this card's own text (WCAG 2.5.3).
       *
       * If this driver is already in your Top 5, the duel says so.
       */}
      {topFivePosition ? (
        <span className="night-chip absolute top-2 left-2 z-1 px-1.5 py-1 text-xs portrait:right-2 portrait:left-auto">
          Your P{topFivePosition}
        </span>
      ) : null}
      <span
        className={`block w-[70%] max-w-44 shrink-0 transition-opacity duration-300 portrait:w-[29%] portrait:max-w-40 ${
          mood === 'sad' ? 'opacity-45' : ''
        }`}
      >
        <DriverHelmet
          code={driver.code}
          team={driver.team}
          number={driver.number}
          mood={mood}
        />
      </span>
      <span className="flex max-w-full min-w-0 flex-col items-center gap-2 portrait:items-start">
        <span
          translate="no"
          className="text-[2.5rem] leading-none font-black tracking-tight min-[360px]:text-[3.25rem] sm:text-[5rem] portrait:text-[2.75rem] portrait:min-[360px]:text-[3.5rem] portrait:min-[380px]:text-[4rem] portrait:sm:text-[6rem]"
        >
          {driver.code}
        </span>
        <span className="sr-only">, </span>
        <DriverNameStack
          name={driver.displayName}
          nationality={driver.nationality}
          className="text-xs min-[350px]:text-sm min-[420px]:text-base sm:text-xl portrait:text-base portrait:min-[360px]:text-lg portrait:sm:text-3xl"
        />
      </span>
    </button>
  );
}
