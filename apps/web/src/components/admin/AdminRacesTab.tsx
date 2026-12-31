import type { Doc } from '@convex-generated/dataModel';
import { Link } from '@tanstack/react-router';
import { Flag } from 'lucide-react';
import { lazy, Suspense, type ReactNode } from 'react';

import { InlineLoader } from '@/components/InlineLoader';
import { formatCalendarDate } from '@/lib/date';

const SHOW_ADMIN_TESTING_SCENARIOS =
  import.meta.env.DEV &&
  import.meta.env.VITE_ENABLE_ADMIN_TESTING_SCENARIOS === 'true';

const AdminScenarioPanel = SHOW_ADMIN_TESTING_SCENARIOS
  ? lazy(() =>
      import('./AdminScenarioPanel').then((module) => ({
        default: module.AdminScenarioPanel,
      })),
    )
  : null;

function AdminRaceRow({
  race,
  borderClassName,
  children,
}: {
  race: Doc<'races'>;
  borderClassName: string;
  children: ReactNode;
}) {
  return (
    <Link
      to="/admin/races/$raceId"
      params={{ raceId: race._id }}
      className={`flex items-center justify-between rounded-lg bg-surface p-4 transition-colors hover:bg-surface-elevated ${borderClassName}`}
    >
      <div>
        <span className="text-sm text-text-muted">Round {race.round}</span>
        <h4 className="font-medium text-text">{race.name}</h4>
      </div>
      {children}
    </Link>
  );
}

function AdminRaceSection({
  title,
  count,
  headingClassName,
  dotClassName,
  races,
  renderRowSuffix,
  rowBorderClassName,
}: {
  title: string;
  count: number;
  headingClassName: string;
  dotClassName: string;
  races: Doc<'races'>[];
  renderRowSuffix: (race: Doc<'races'>) => ReactNode;
  rowBorderClassName: string;
}) {
  if (races.length === 0) {
    return null;
  }

  return (
    <section>
      <h3
        className={`mb-4 flex items-center gap-2 text-lg font-semibold ${headingClassName}`}
      >
        <span className={`h-2 w-2 rounded-full ${dotClassName}`}></span>
        {title} ({count})
      </h3>
      <div className="space-y-2">
        {races.map((race) => (
          <AdminRaceRow
            key={race._id}
            race={race}
            borderClassName={rowBorderClassName}
          >
            {renderRowSuffix(race)}
          </AdminRaceRow>
        ))}
      </div>
    </section>
  );
}

type AdminRacesTabProps = {
  races: Doc<'races'>[] | undefined;
  upcomingRaces: Doc<'races'>[];
  lockedRaces: Doc<'races'>[];
  finishedRaces: Doc<'races'>[];
  cancelledRaces: Doc<'races'>[];
};

export function AdminRacesTab({
  races,
  upcomingRaces,
  lockedRaces,
  finishedRaces,
  cancelledRaces,
}: AdminRacesTabProps) {
  return (
    <>
      <div className="mb-8">
        <h2 className="mb-1 text-xl font-semibold text-text">
          Races & Results
        </h2>
        <p className="text-sm text-text-muted">
          Publish session classifications for each race.
        </p>
      </div>

      {races === undefined ? (
        <InlineLoader />
      ) : (
        <div className="space-y-8">
          {AdminScenarioPanel ? (
            <Suspense fallback={<InlineLoader />}>
              <AdminScenarioPanel />
            </Suspense>
          ) : null}

          <AdminRaceSection
            title="Awaiting Results"
            count={lockedRaces.length}
            headingClassName="text-amber-400"
            dotClassName="bg-amber-400"
            races={lockedRaces}
            rowBorderClassName="border border-amber-500/30"
            renderRowSuffix={() => (
              <span className="rounded-full bg-amber-500/20 px-3 py-1 text-sm text-amber-400">
                Publish Results
              </span>
            )}
          />

          <AdminRaceSection
            title="Upcoming"
            count={upcomingRaces.length}
            headingClassName="text-emerald-400"
            dotClassName="bg-emerald-400"
            races={upcomingRaces}
            rowBorderClassName="border border-border"
            renderRowSuffix={(race) => (
              <span
                className="text-sm text-text-muted"
                suppressHydrationWarning
              >
                {formatCalendarDate(race.raceStartAt)}
              </span>
            )}
          />

          <AdminRaceSection
            title="Completed"
            count={finishedRaces.length}
            headingClassName="text-text-muted"
            dotClassName="bg-text-muted"
            races={finishedRaces}
            rowBorderClassName="border border-border"
            renderRowSuffix={() => (
              <span className="rounded-full bg-surface-elevated px-3 py-1 text-sm text-text-muted">
                Completed
              </span>
            )}
          />

          <AdminRaceSection
            title="Called Off"
            count={cancelledRaces.length}
            headingClassName="text-red-400"
            dotClassName="bg-red-400"
            races={cancelledRaces}
            rowBorderClassName="border border-red-500/30"
            renderRowSuffix={() => (
              <span className="rounded-full bg-red-500/20 px-3 py-1 text-sm text-red-400">
                Cancelled
              </span>
            )}
          />

          {races.length === 0 && (
            <div className="rounded-xl border border-border bg-surface p-8 text-center">
              <Flag className="mx-auto mb-4 h-16 w-16 text-text-muted" />
              <h3 className="mb-2 text-xl font-semibold text-text">No races</h3>
              <p className="text-text-muted">
                Races are managed outside this interface.
              </p>
            </div>
          )}
        </div>
      )}
    </>
  );
}
