import { Link } from '@tanstack/react-router';
import type { ReactNode } from 'react';

import { getCountryCodeForRace } from '@/lib/raceCountries';

import { RaceFlag } from '../RaceFlag';
import { formatRelativeTime } from './helpers';

/** The top of a feed block: whose race, which part of it, and when. */
export function RaceBlockHeader({
  raceName,
  raceSlug,
  label,
  createdAt,
  status,
  children,
}: {
  raceName?: string;
  raceSlug?: string;
  label: ReactNode;
  createdAt?: number;
  status?: ReactNode;
  /** Inside the same link, under the race: the result, for example. */
  children?: ReactNode;
}) {
  const countryCode = raceSlug
    ? getCountryCodeForRace({ slug: raceSlug })
    : null;
  const content = (
    <>
      <span className="flex items-center gap-3">
        {countryCode ? <RaceFlag countryCode={countryCode} size="md" /> : null}
        <span className="min-w-0 flex-1 leading-tight">
          <span className="block truncate text-lg font-black tracking-tight">
            {raceName}
          </span>
          <span className="block text-sm font-bold text-text-soft">
            {label}
          </span>
        </span>
        <span className="shrink-0 text-right text-sm leading-tight">
          {createdAt ? (
            <span className="block text-text-muted" suppressHydrationWarning>
              {formatRelativeTime(createdAt)}
            </span>
          ) : null}
          {status}
        </span>
      </span>
      {children}
    </>
  );
  return raceSlug ? (
    <Link
      to="/races/$raceSlug"
      params={{ raceSlug }}
      className="block px-3 py-3 sm:px-4"
    >
      {content}
    </Link>
  ) : (
    <div className="px-3 py-3 sm:px-4">{content}</div>
  );
}
