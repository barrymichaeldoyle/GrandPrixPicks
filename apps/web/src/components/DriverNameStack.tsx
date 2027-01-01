import { splitDriverName } from '@grandprixpicks/shared/driverName';

import { Flag } from './Flag';

/**
 * A driver's full name on two rows, first name over surname, with a flag as
 * tall as both. Always two rows, so a long name never wraps where a short one
 * beside it does not. Sized by the font size it is given.
 */
export function DriverNameStack({
  name,
  nationality,
  className = '',
  flagClassName = '',
}: {
  name: string;
  nationality?: string | null;
  className?: string;
  flagClassName?: string;
}) {
  const { first, last } = splitDriverName(name);
  return (
    <span
      className={`flex max-w-full min-w-0 items-center gap-1.5 text-left leading-[1.15] font-bold ${className}`}
    >
      {nationality ? (
        <span className={`block h-[2.1em] shrink-0 ${flagClassName}`}>
          <Flag code={nationality} size="full" />
        </span>
      ) : null}
      <span className="min-w-0">
        {first ? <span className="block truncate">{first} </span> : null}
        <span className="block truncate">{last}</span>
      </span>
    </span>
  );
}
