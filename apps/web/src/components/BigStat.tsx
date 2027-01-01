import type { ReactNode } from 'react';

/** One big number and what it counts. Goes in a `dl`. */
export function BigStat({
  value,
  label,
  accent = false,
}: {
  value: ReactNode;
  label: string;
  accent?: boolean;
}) {
  return (
    <div className="flex flex-col-reverse justify-end">
      <dt className="mt-1 text-sm font-bold text-text-soft">{label}</dt>
      <dd
        className={`text-5xl leading-none font-black tabular-nums ${
          accent ? 'text-accent' : 'text-text'
        }`}
      >
        {value}
      </dd>
    </div>
  );
}
