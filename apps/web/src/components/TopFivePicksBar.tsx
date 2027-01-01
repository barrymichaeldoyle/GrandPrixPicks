import type { Id } from '@convex-generated/dataModel';

import type { RosterDriver } from '@/lib/roster';
import { isRacing, resolvePicks } from '@/lib/roster';

import { DriverHelmet } from './night/DriverHelmet';
import { plateStyle } from './night/plateStyle';

/**
 * A saved Top 5 on one line: a helmet looking over each code, in order. The
 * full-size version is `TopFivePodium`.
 */
export function TopFivePicksBar({
  picks,
  drivers,
  className = 'mt-2',
}: {
  picks: Id<'drivers'>[];
  drivers: RosterDriver[];
  className?: string;
}) {
  // Five saved picks render as five plates. A driver who has lost their seat
  // since is struck through rather than dropped.
  const pickedDrivers = resolvePicks(picks, drivers);

  if (pickedDrivers.length === 0) {
    return null;
  }

  return (
    <ol
      className={`grid max-w-lg grid-cols-5 gap-1.5 ${className}`}
      aria-label="Your Top 5, in order"
      data-testid="top-five-picks-bar"
    >
      {pickedDrivers.map((driver, index) => {
        const racing = isRacing(driver);
        return (
          <li
            key={driver._id}
            className={`relative min-w-0 ${racing ? '' : 'opacity-55'}`}
            style={plateStyle(driver.team)}
            title={racing ? undefined : 'Not racing this round'}
          >
            <span className="absolute top-1 right-1.5 text-base font-black text-text-muted">
              {index + 1}
            </span>
            <span className="relative -mb-2 ml-1 block w-[52%] max-w-12">
              <DriverHelmet
                code={driver.code}
                team={driver.team}
                blink={false}
              />
            </span>
            <span
              translate="no"
              className={`relative block rounded-[11px] border border-ink bg-(--plate-fill) pt-1.5 pb-2 text-center text-base leading-none font-black tracking-tight text-(--plate-ink) shadow-[inset_0_-4px_0_#0003] min-[390px]:text-xl sm:text-2xl ${
                racing ? '' : 'line-through'
              }`}
            >
              {driver.code}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
