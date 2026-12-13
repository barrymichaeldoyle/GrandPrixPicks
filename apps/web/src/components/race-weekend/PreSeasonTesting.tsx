import type { api } from '@convex-generated/api';
import type { FunctionReturnType } from 'convex/server';
import { formatPracticeLap } from '@grandprixpicks/shared/practice';
import { preSeasonTestingSentences } from '@grandprixpicks/shared/preSeasonTesting';

import { DriverBadge } from '@/components/DriverBadge';
import { RaceWriteupSection } from '@/components/race-writeups/RaceWriteupSection';

type Testing = NonNullable<
  FunctionReturnType<typeof api.preSeasonTesting.getForRaceSlug>
>;

/**
 * Pre-season testing on the season opener's page: the fastest lap and the
 * mileage in prose, and every driver's best lap and laps in a table behind a
 * disclosure. No positions: a testing order is not a classification.
 */
export function PreSeasonTesting({ testing }: { testing: Testing }) {
  return (
    <RaceWriteupSection id="pre-season-testing" heading="Pre-season testing">
      <p className="gpp-reading-copy mt-4 text-text-muted">
        {preSeasonTestingSentences(testing).join(' ')}
      </p>
      <details className="mt-4 max-w-md">
        <summary className="min-h-11 cursor-pointer content-center rounded-sm text-sm font-semibold text-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">
          Every driver&rsquo;s best lap
        </summary>
        <table className="mt-2 w-full border border-border bg-surface text-sm">
          <thead>
            <tr className="border-b border-border text-left text-xs text-text-muted">
              <th scope="col" className="px-3 py-2 font-medium">
                Driver
              </th>
              <th scope="col" className="px-3 py-2 text-right font-medium">
                Best lap
              </th>
              <th scope="col" className="px-3 py-2 text-right font-medium">
                Laps
              </th>
            </tr>
          </thead>
          <tbody>
            {testing.drivers.map((driver) => (
              <tr
                key={driver.driverNumber}
                className="border-b border-border/60 last:border-0"
              >
                <th scope="row" className="px-3 py-1.5 text-left font-normal">
                  <div className="flex min-w-0 items-center gap-2">
                    <DriverBadge
                      code={driver.code}
                      displayName={driver.displayName}
                      team={driver.team ?? undefined}
                      number={driver.driverNumber}
                      size="sm"
                      prerenderTooltip={false}
                    />
                    <span className="min-w-0 truncate text-text">
                      {driver.displayName}
                    </span>
                  </div>
                </th>
                <td className="gpp-mono px-3 py-1.5 text-right text-xs text-text">
                  {formatPracticeLap(driver.bestLapSeconds ?? undefined)}
                </td>
                <td className="gpp-mono px-3 py-1.5 text-right text-xs text-text">
                  {driver.laps}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </RaceWriteupSection>
  );
}
