import type { ComponentProps, ReactNode } from 'react';

import { StandingsPodium } from './StandingsPodium';

/** A standings page's opening: the title and its story beside the top three. */
export function StandingsHeader({
  title,
  summary,
  drivers,
  children,
}: {
  title: string;
  summary: string;
  drivers: ComponentProps<typeof StandingsPodium>['drivers'];
  /** The facts that date the table. */
  children?: ReactNode;
}) {
  return (
    <header className="grid items-end gap-x-8 gap-y-4 md:grid-cols-[minmax(0,1fr)_minmax(0,26rem)]">
      <div>
        <h1 className="night-title">{title}</h1>
        <p className="mt-4 max-w-xl text-base leading-relaxed text-text sm:text-lg">
          {summary}
        </p>
        {children}
      </div>
      <StandingsPodium drivers={drivers} />
    </header>
  );
}
