import type { Id } from '@convex-generated/dataModel';
import type { ReactNode } from 'react';

import type { RosterDriver } from '@/lib/roster';

import { Button } from './Button/Button';
import { TopFivePodium } from './TopFivePodium';

/** The end of a first entry: both games saved, five happy helmets. */
export function PicksDone({
  picks,
  drivers,
  onDone,
  share,
}: {
  picks: Id<'drivers'>[];
  drivers: RosterDriver[];
  onDone: () => void;
  /** A share button for these picks. */
  share?: ReactNode;
}) {
  return (
    <div className="pt-2 pb-6 text-center" data-testid="picks-done">
      <p className="night-title gpp-row-in" role="status">
        You’re in!
      </p>
      <TopFivePodium
        picks={picks}
        drivers={drivers}
        mood="happy"
        className="mt-8"
        testId="picks-done-top5"
      />
      <div className="mx-auto mt-8 flex w-full max-w-md flex-col gap-3">
        <Button size="lg" className="w-full" onClick={onDone}>
          Done
        </Button>
        {share}
      </div>
    </div>
  );
}
