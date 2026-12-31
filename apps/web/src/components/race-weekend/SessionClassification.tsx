import { parseAmendmentSourceUrl } from '@grandprixpicks/shared/amendmentSource';
import type { DriverStatus } from '@grandprixpicks/shared/driverStatus';
import {
  DRIVER_STATUS_DESCRIPTIONS,
  DRIVER_STATUSES,
} from '@grandprixpicks/shared/driverStatus';
import { Link } from '@tanstack/react-router';
import type { CSSProperties } from 'react';

import { CodePlate } from '@/components/night/CodePlate';
import { useUserDateFormat } from '@/lib/useUserDateFormat';

export type ClassifiedDriver = {
  code: string;
  displayName: string;
  team: string | null;
  /** Set only when the driver is not a ranked finisher. */
  status?: DriverStatus | null;
  /** A lap time or a gap, for practice. */
  figure?: string;
};

export type ResultAmendment = {
  note: string;
  amendedAt: number;
  sourceUrl?: string;
};

/**
 * The whole field in running order, down the columns, as code plates. A driver
 * who did not finish has no number: their place in the list only exists so a
 * team-mate duel has an order to read.
 */
export function SessionClassification({
  order,
  amendment,
}: {
  order: readonly ClassifiedDriver[];
  amendment?: ResultAmendment;
}) {
  const { formatDate } = useUserDateFormat();
  const timed = order.some((driver) => driver.figure);
  // Checked here so a bad row can never put a non-FIA link beside our note.
  const sourceUrl = parseAmendmentSourceUrl(amendment?.sourceUrl);
  return (
    <>
      <ol
        className={`grid grid-flow-col gap-x-2 gap-y-1.5 md:gap-x-6 ${
          timed
            ? 'grid-cols-2 md:grid-cols-4'
            : 'grid-cols-3 max-[23.75rem]:gap-x-1 md:grid-cols-4'
        } [grid-template-rows:repeat(var(--rows),auto)] md:[grid-template-rows:repeat(var(--rows-md),auto)]`}
        style={
          {
            '--rows': Math.ceil(order.length / (timed ? 2 : 3)),
            '--rows-md': Math.ceil(order.length / 4),
          } as CSSProperties
        }
      >
        {order.map((driver, index) => (
          <li key={driver.code} className="flex items-center gap-1.5">
            <span className="w-6 shrink-0 text-right text-base font-black tabular-nums">
              {driver.status ? null : index + 1}
            </span>
            <CodePlate
              code={driver.code}
              team={driver.team}
              className={`min-w-0! max-[23.75rem]:text-base ${timed ? 'w-14 shrink-0' : 'flex-1'} ${driver.status ? 'opacity-50' : ''}`}
            />
            {driver.figure ? (
              <span className="min-w-0 flex-1 text-right text-sm font-bold tabular-nums">
                {driver.figure}
              </span>
            ) : null}
            <span className="sr-only">
              {driver.displayName}
              {driver.status
                ? `, ${DRIVER_STATUS_DESCRIPTIONS[driver.status].toLowerCase()}`
                : ''}
            </span>
          </li>
        ))}
      </ol>
      {DRIVER_STATUSES.map((status) => {
        const names = order
          .filter((driver) => driver.status === status)
          .map((driver) => driver.displayName);
        return names.length > 0 ? (
          <p key={status} className="mt-3 text-sm md:text-base">
            {DRIVER_STATUS_DESCRIPTIONS[status]}: {names.join(', ')}
          </p>
        ) : null;
      })}
      {amendment ? (
        <div
          className="mt-3 text-sm md:text-base"
          data-testid="results-amended-banner"
        >
          <p>
            <b suppressHydrationWarning>
              Results amended {formatDate(amendment.amendedAt)}.
            </b>{' '}
            {amendment.note}
          </p>
          <p className="mt-1 flex flex-wrap gap-x-5">
            {sourceUrl ? (
              <a
                href={sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="FIA decision (opens in a new tab)"
                className="gpp-touch-target night-link"
              >
                FIA decision
              </a>
            ) : null}
            <Link to="/results-policy" className="gpp-touch-target night-link">
              Why results change
            </Link>
          </p>
        </div>
      ) : null}
    </>
  );
}
