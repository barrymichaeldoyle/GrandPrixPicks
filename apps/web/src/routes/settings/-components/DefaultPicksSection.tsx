import { api } from '@convex-generated/api';
import { selectionsByTeam } from '@grandprixpicks/shared/seasonPicksGrid';
import { useMutation } from 'convex/react';
import type { FunctionReturnType } from 'convex/server';
import { ListChecks } from 'lucide-react';
import { useState } from 'react';

import { Button } from '@/components/Button/Button';
import { PicksFocusOverlay } from '@/components/PicksFocusOverlay';
import type { SeasonGrid } from '@/components/seasonPicks/grid';
import { PicksEditor } from '@/components/seasonPicks/PicksEditor';
import { PicksSummary } from '@/components/seasonPicks/PicksSummary';
import { SettingsSection } from '@/components/SettingsSection';
import { useQuery } from '@/integrations/convex/query';

export type MyDefaultPicks = NonNullable<
  FunctionReturnType<typeof api.defaultPicks.getMyDefaultPicks>
>;

/**
 * Default picks in `/settings` (`docs/season-picks.md`, "Default picks").
 * Rendered by the settings page only once season picks are announced.
 */
export function DefaultPicksSettings() {
  const defaults = useQuery(api.defaultPicks.getMyDefaultPicks, {});
  const grid = useQuery(
    api.seasonPicks.getSeasonPicksGrid,
    defaults?.appliesInSeason
      ? { season: defaults.season, scope: 'default_picks' }
      : 'skip',
  );
  if (!defaults?.appliesInSeason || grid === undefined) {
    return null;
  }
  return <DefaultPicksSection defaults={defaults} grid={grid} />;
}

export function DefaultPicksSection({
  defaults,
  grid,
}: {
  defaults: MyDefaultPicks;
  grid: SeasonGrid;
}) {
  const update = useMutation(api.defaultPicks.updateMyDefaultPicks);
  const [editing, setEditing] = useState(false);
  const picks = defaults.defaultPicks;

  return (
    <SettingsSection
      id="default-picks"
      title="Default picks"
      icon={<ListChecks className="h-5 w-5 text-accent" />}
      headerRight={
        picks ? (
          <Button
            variant="text"
            size="sm"
            onClick={() => setEditing(true)}
            data-testid="default-picks-edit"
          >
            Change
          </Button>
        ) : null
      }
    >
      <div className="space-y-4">
        <div className="space-y-1 text-sm text-text-muted">
          <p>Used for any session you don’t pick yourself.</p>
          <p>
            They start as your season picks, or your first weekend’s picks.
            Change them whenever you like: it doesn’t change your season picks.
          </p>
        </div>

        {picks ? (
          <PicksSummary
            grid={grid}
            topFive={picks.topFive}
            selections={selectionsByTeam(picks.duels)}
            top5Title="Top 5"
          />
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-text">No default picks yet.</p>
            <Button
              size="sm"
              variant="primary"
              onClick={() => setEditing(true)}
              data-testid="default-picks-start"
            >
              Set default picks
            </Button>
          </div>
        )}
      </div>

      <PicksFocusOverlay
        open={editing}
        onClose={() => setEditing(false)}
        title="Default picks"
        subtitle={String(defaults.season)}
      >
        <div className="pb-4 sm:pb-0">
          <PicksEditor
            id="default-picks"
            grid={grid}
            initialTopFive={picks?.topFive ?? []}
            initialSelections={selectionsByTeam(picks?.duels ?? [])}
            top5Title="Top 5"
            saveLabel="Save default picks"
            errorMessage="Your default picks weren’t saved. Try again."
            onCancel={() => setEditing(false)}
            onSave={async (topFive, duels) => {
              await update({ season: defaults.season, topFive, duels });
              setEditing(false);
            }}
          />
        </div>
      </PicksFocusOverlay>
    </SettingsSection>
  );
}
