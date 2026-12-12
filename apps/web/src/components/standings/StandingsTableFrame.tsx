import type { ReactNode } from 'react';

/**
 * The scroll container every standings table sits in.
 *
 * `role="region"` with a name and a tab stop is what makes a table that can
 * scroll sideways reachable by keyboard: without it the only way to reach the
 * columns past the edge of a phone is a swipe.
 */
export function StandingsTableFrame({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div
      role="region"
      aria-label={label}
      tabIndex={0}
      className="overflow-x-auto rounded-xl border border-border focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
    >
      {children}
    </div>
  );
}
