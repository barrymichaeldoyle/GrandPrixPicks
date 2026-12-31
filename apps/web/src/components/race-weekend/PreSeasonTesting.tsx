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
      <p className="gpp-reading-copy mt-4">
        {preSeasonTestingSentences(testing).join(' ')}
      </p>
      <details className="mt-4 max-w-md">
        <summary className="min-h-11 cursor-pointer content-center text-lg font-bold">
          Every driver&rsquo;s best lap
        </summary>
        <table className="mt-2 w-full">
          <thead>
            <tr className="text-left text-sm text-text-muted">
              <th scope="col" className="py-2 font-bold">
                Driver
              </th>
              <th scope="col" className="py-2 pl-3 text-right font-bold">
                Best lap
              </th>
              <th scope="col" className="py-2 pl-3 text-right font-bold">
                Laps
              </th>
            </tr>
          </thead>
          <tbody>
            {testing.drivers.map((driver) => (
              <tr
                key={driver.driverNumber}
                className="border-t-3 border-rd-rule"
              >
                <th scope="row" className="py-1.5 text-left font-normal">
                  <div className="flex min-w-0 items-center gap-3">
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
                <td className="py-1.5 pl-3 text-right font-bold tabular-nums">
                  {formatPracticeLap(driver.bestLapSeconds ?? undefined)}
                </td>
                <td className="py-1.5 pl-3 text-right font-bold tabular-nums">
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
