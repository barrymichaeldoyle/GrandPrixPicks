import { selectionsByTeam } from '@grandprixpicks/shared/seasonPicksGrid';
import { useMutation } from 'convex/react';
import type { FunctionReturnType } from 'convex/server';
import { useState } from 'react';

import { api } from '../../integrations/convex/api';
import { useQuery } from '../../integrations/convex/query';
import { useSeasonPicksStatus } from '../../lib/useSeasonPicksStatus';
import { Text, View } from '../../tw';
import { NightButton } from '../night/NightButton';
import type { SeasonGrid } from '../seasonPicks/SeasonPicksEditor';
import { SeasonPicksEditorModal } from '../seasonPicks/SeasonPicksEditorModal';
import { SeasonPicksSummary } from '../seasonPicks/SeasonPicksSummary';
import { NightTitle } from '../ui/Night';
import { PrimaryButton } from '../ui/PrimaryButton';

type MyDefaultPicks = NonNullable<
  FunctionReturnType<typeof api.defaultPicks.getMyDefaultPicks>
>;

/**
 * Default picks in Settings (`docs/season-picks.md`, "Default picks"): web's
 * `DefaultPicksSection`, with its copy.
 *
 * Renders nothing, section heading included, until the backend says season
 * picks are announced (`useSeasonPicksStatus`) and the default picks season
 * takes defaults.
 */
export function DefaultPicksSettings() {
  const { announced } = useSeasonPicksStatus();
  const defaults = useQuery(
    api.defaultPicks.getMyDefaultPicks,
    announced ? {} : 'skip',
  );
  const grid = useQuery(
    api.seasonPicks.getSeasonPicksGrid,
    announced && defaults?.appliesInSeason
      ? { season: defaults.season, scope: 'default_picks' }
      : 'skip',
  );
  if (!announced || !defaults?.appliesInSeason || grid === undefined) {
    return null;
  }
  return <DefaultPicksSection defaults={defaults} grid={grid} />;
}

function DefaultPicksSection({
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
    <View className="gap-2.5">
      <View className="flex-row items-center justify-between">
        <NightTitle compact>Default picks</NightTitle>
        {picks ? (
          <NightButton
            accessibilityLabel="Change default picks"
            label="Change"
            onPress={() => setEditing(true)}
            size="sm"
            tone="cream"
          />
        ) : null}
      </View>

      <Text className="text-foreground text-[16px] leading-[22px]">
        Used for any session you don’t pick yourself. They start as your season
        picks, or your first weekend’s picks. Changing them doesn’t change your
        season picks.
      </Text>

      {picks ? (
        <SeasonPicksSummary
          grid={grid}
          selections={selectionsByTeam(picks.duels)}
          top5Title="Top 5"
          topFive={picks.topFive}
        />
      ) : (
        <View className="gap-3">
          <Text className="text-foreground text-[17px] font-bold">
            No default picks yet.
          </Text>
          <PrimaryButton
            label="Set default picks"
            onPress={() => setEditing(true)}
          />
        </View>
      )}

      {editing ? (
        <SeasonPicksEditorModal
          onClose={() => setEditing(false)}
          subtitle={String(defaults.season)}
          title="Default picks"
          errorMessage="Your default picks weren’t saved. Try again."
          grid={grid}
          initialSelections={selectionsByTeam(picks?.duels ?? [])}
          initialTopFive={picks?.topFive ?? []}
          onSave={async (topFive, duels) => {
            await update({ season: defaults.season, topFive, duels });
            setEditing(false);
          }}
          saveLabel="Save default picks"
          top5Title="Top 5"
        />
      ) : null}
    </View>
  );
}
