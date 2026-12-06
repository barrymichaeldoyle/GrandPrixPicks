import { selectionsByTeam } from '@grandprixpicks/shared/seasonPicksGrid';
import { useMutation } from 'convex/react';
import type { FunctionReturnType } from 'convex/server';
import { useState } from 'react';

import { api } from '../../integrations/convex/api';
import { useQuery } from '../../integrations/convex/query';
import { useSeasonPicksStatus } from '../../lib/useSeasonPicksStatus';
import { PickEditorModal } from '../../screens/picks/PicksStates';
import { Pressable, Text, View } from '../../tw';
import {
  SeasonPicksEditor,
  type SeasonGrid,
} from '../seasonPicks/SeasonPicksEditor';
import { SeasonPicksSummary } from '../seasonPicks/SeasonPicksSummary';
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
  const [dragging, setDragging] = useState(false);
  const picks = defaults.defaultPicks;

  return (
    <View className="gap-2.5">
      <View className="flex-row items-center justify-between">
        <Text className="text-muted pb-0.5 text-xs font-medium">
          Default picks
        </Text>
        {picks ? (
          <Pressable
            accessibilityLabel="Change default picks"
            accessibilityRole="button"
            className="min-h-11 justify-center px-1"
            onPress={() => setEditing(true)}
          >
            <Text className="text-[13px] font-bold text-accent">Change</Text>
          </Pressable>
        ) : null}
      </View>

      <View className="gap-1">
        <Text className="text-muted text-sm">
          Used for any session you don’t pick yourself.
        </Text>
        <Text className="text-muted text-sm">
          They start as your season picks, or your first weekend’s picks. Change
          them whenever you like: it doesn’t change your season picks.
        </Text>
      </View>

      {picks ? (
        <SeasonPicksSummary
          grid={grid}
          selections={selectionsByTeam(picks.duels)}
          top5Title="Top 5"
          topFive={picks.topFive}
        />
      ) : (
        <View className="gap-3">
          <Text className="text-foreground text-sm">No default picks yet.</Text>
          <PrimaryButton
            label="Set default picks"
            onPress={() => setEditing(true)}
          />
        </View>
      )}

      {editing ? (
        <PickEditorModal
          onClose={() => setEditing(false)}
          scrollEnabled={!dragging}
          subtitle={String(defaults.season)}
          title="Default picks"
        >
          <SeasonPicksEditor
            errorMessage="Your default picks weren’t saved. Try again."
            grid={grid}
            initialSelections={selectionsByTeam(picks?.duels ?? [])}
            initialTopFive={picks?.topFive ?? []}
            onCancel={() => setEditing(false)}
            onDraggingChange={setDragging}
            onSave={async (topFive, duels) => {
              await update({ season: defaults.season, topFive, duels });
              setEditing(false);
            }}
            saveLabel="Save default picks"
            top5Title="Top 5"
          />
        </PickEditorModal>
      ) : null}
    </View>
  );
}
