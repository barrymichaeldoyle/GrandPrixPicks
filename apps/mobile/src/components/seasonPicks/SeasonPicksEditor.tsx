import {
  deriveTeamSelections,
  gridAsMatchups,
  teamChoices,
} from '@grandprixpicks/shared/seasonPicksGrid';
import { useConvexConnectionState } from 'convex/react';
import type { FunctionReturnType } from 'convex/server';
import * as Haptics from 'expo-haptics';
import { useState } from 'react';
import { Alert } from 'react-native';

import type { api, ConvexId } from '../../integrations/convex/api';
import type { SeasonPicksEdit } from '../../lib/seasonPicks';
import { Text, View } from '../../tw';
import { useEditorScrollToTop } from '../../lib/editorScroll';
import { DraggableTop5 } from '../predict/DraggableTop5';
import { H2HDuelPicker } from '../predict/H2HDuelPicker';
import { NightButton } from '../night/NightButton';

/** `seasonPicks.getSeasonPicksGrid`, the declared grid a season is picked from. */
export type SeasonGrid = FunctionReturnType<
  typeof api.seasonPicks.getSeasonPicksGrid
>;

export type SeasonPicksStep = 'top5' | 'teammates';

export type TeamChoice = { team: string; driverId: ConvexId<'drivers'> };

/**
 * The two-step editor behind season picks and default picks: a Top 5, then
 * one driver per team. Mobile's weekend pickers as they are (`DraggableTop5`,
 * `H2HDuelPicker`), so the three read the same, as web's `PicksEditor` does
 * with its own: one team at a time, starting with the teams the Top 5 does not
 * already answer.
 *
 * Nothing is saved until the second step's button, because both mutations
 * take the whole set: a Top 5 alone is not a season pick.
 */
export function SeasonPicksEditor({
  grid,
  initialTopFive,
  initialSelections,
  saveLabel,
  errorMessage,
  step,
  onStepChange,
  onSave,
  onEdit,
  savesOnDevice = false,
  onDraggingChange,
}: {
  grid: SeasonGrid;
  initialTopFive: ReadonlyArray<string>;
  initialSelections: Record<string, string>;
  saveLabel: string;
  /** The modal's, because its title and back button follow it. */
  step: SeasonPicksStep;
  onStepChange: (step: SeasonPicksStep) => void;
  /** Shown when the save fails. */
  errorMessage: string;
  onSave: (
    topFive: ConvexId<'drivers'>[],
    choices: TeamChoice[],
  ) => Promise<void>;
  /** Every change to the picks, before anything is saved. */
  onEdit?: (edit: SeasonPicksEdit) => void;
  /** The save writes to this device (a guest's draft), so it works offline. */
  savesOnDevice?: boolean;
  /** The modal's scroll locks while a Top 5 row is dragged. */
  onDraggingChange?: (dragging: boolean) => void;
}) {
  const scrollToTop = useEditorScrollToTop();
  const [topFive, setTopFive] = useState<string[]>([...initialTopFive]);
  const [tapped, setTapped] = useState<Record<string, string>>({});
  // What the editor opened with: a guest's draft changes with every edit.
  const [opened] = useState({
    topFive: initialTopFive,
    selections: initialSelections,
  });
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  // Saves refuse to start offline rather than queue (docs/mobile-mvp.md).
  const { isWebSocketConnected } = useConvexConnectionState();

  const matchups = gridAsMatchups(grid);

  function derive(nextTopFive: string[], nextTapped: Record<string, string>) {
    return deriveTeamSelections({
      matchups,
      topFive: nextTopFive,
      tapped: nextTapped,
      saved: opened.selections,
      savedTopFive: opened.topFive,
    });
  }

  const { selections, inferredTeams } = derive(topFive, tapped);
  const teamsPicked = teamChoices(grid, selections).length;
  const teamsLeft = matchups.length - teamsPicked;

  function changeTopFive(next: string[]) {
    setTopFive(next);
    onEdit?.({
      topFive: next,
      selections: derive(next, tapped).selections,
    });
  }

  function selectTeammate(team: string, driverId: string) {
    const next = { ...tapped, [team]: driverId };
    setTapped(next);
    onEdit?.({ topFive, selections: derive(topFive, next).selections });
  }

  /** Leaving teams out is allowed, but it should be a choice, not a miss. */
  function confirmSave() {
    if (teamsLeft === 0) {
      void save();
      return;
    }
    Alert.alert(
      `${teamsLeft} ${teamsLeft === 1 ? 'team has' : 'teams have'} no pick`,
      undefined,
      [
        { text: 'Keep picking', style: 'cancel' },
        { text: 'Save anyway', onPress: () => void save() },
      ],
    );
  }

  async function save() {
    setSaving(true);
    setFailed(false);
    try {
      if (!savesOnDevice && !isWebSocketConnected) {
        throw new Error('offline');
      }
      await onSave(
        topFive as ConvexId<'drivers'>[],
        teamChoices<ConvexId<'drivers'>>(grid, selections),
      );
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      setFailed(true);
    } finally {
      setSaving(false);
    }
  }

  if (step === 'top5') {
    return (
      <DraggableTop5
        action={
          <NightButton
            accessibilityLabel={
              topFive.length === 5 ? undefined : `${topFive.length} of 5 picked`
            }
            disabled={topFive.length !== 5}
            label={topFive.length === 5 ? 'Next' : `${topFive.length}/5`}
            onPress={() => {
              onStepChange('teammates');
              scrollToTop();
            }}
            size="lg"
          />
        }
        drivers={grid.drivers}
        onChange={changeTopFive}
        onDraggingChange={onDraggingChange}
        picks={topFive}
      />
    );
  }

  return (
    <View className="grow gap-3 pt-3">
      <H2HDuelPicker
        disabled={saving}
        inferredMatchupIds={inferredTeams}
        matchups={matchups}
        onSelect={selectTeammate}
        selections={selections}
        topFivePositions={Object.fromEntries(
          topFive.map((driverId, index) => [driverId, index + 1]),
        )}
      />
      {failed ? (
        <Text
          accessibilityRole="alert"
          className="text-center text-[16px] font-bold text-error"
        >
          {errorMessage}
        </Text>
      ) : null}
      <View className="mt-auto pt-2">
        <NightButton
          busy={saving}
          label={saveLabel}
          onPress={confirmSave}
          size="lg"
        />
      </View>
    </View>
  );
}
