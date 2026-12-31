import type { Id } from '@convex-generated/dataModel';
import type { HelmetMood } from '@grandprixpicks/shared/gridArt';

import type { RosterDriver } from '@/lib/roster';
import { isRacing, resolvePicks } from '@/lib/roster';

import { Podium } from './night/Podium';
import { PodiumSlot } from './night/PodiumSlot';

/** Full points smile, a miss is crossed out, anything between is plain. */
export function pickMood(points: number): HelmetMood {
  return points >= 5 ? 'happy' : points > 0 ? 'ok' : 'out';
}

/**
 * A saved Top 5 as its five podium blocks. The big version, for the picks a
 * page is about; `TopFivePicksBar` is the one-line version for elsewhere.
 */
export function TopFivePodium({
  picks,
  drivers,
  points,
  mood,
  onEdit,
  className = '',
  testId = 'top-five-picks-bar',
}: {
  picks: Id<'drivers'>[];
  drivers: RosterDriver[];
  /** Scored: what each pick earned, by driver. Sets the faces too. */
  points?: Partial<Record<string, number>>;
  /** Every face, when nothing is scored yet. */
  mood?: HelmetMood;
  /**
   * Opens the Top 5 editor. Omit for a read-only podium: a locked session, or
   * one that is scored.
   */
  onEdit?: () => void;
  className?: string;
  testId?: string;
}) {
  // A driver who has lost the seat since keeps their block, marked out.
  const pickedDrivers = resolvePicks(picks, drivers);
  if (pickedDrivers.length === 0) {
    return null;
  }

  return (
    <div
      role="group"
      aria-label="Your Top 5, in order"
      className={`mx-auto w-full max-w-[47.5rem] ${className}`}
      data-testid={testId}
    >
      <Podium>
        {pickedDrivers.map((driver, index) => {
          const racing = isRacing(driver);
          const earned = points?.[driver._id];
          const slot = (
            <>
              <PodiumSlot
                position={index + 1}
                driver={{
                  code: driver.code,
                  team: driver.team,
                  nationality: driver.nationality,
                }}
                points={earned}
                mood={
                  earned === undefined
                    ? racing
                      ? mood
                      : 'sad'
                    : pickMood(earned)
                }
              />
              {racing || earned !== undefined ? null : (
                <span className="night-chip absolute inset-x-0 bottom-3 mx-auto w-fit bg-result-miss! px-1.5 text-xs text-ink!">
                  Out
                  <span className="sr-only">, not racing this round</span>
                </span>
              )}
            </>
          );
          return onEdit ? (
            // Not a tab stop: all five open the same editor, and the Edit
            // button beside them is the keyboard route.
            <button
              key={driver._id}
              type="button"
              tabIndex={-1}
              onClick={onEdit}
              aria-label={`Edit your Top 5. ${index + 1}, ${driver.code}`}
              className="relative block w-full rounded-xl transition-[scale] active:scale-95"
            >
              {slot}
            </button>
          ) : (
            <div key={driver._id} className="relative">
              {slot}
            </div>
          );
        })}
      </Podium>
    </div>
  );
}
