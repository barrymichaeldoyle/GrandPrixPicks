import {
  gridAsMatchups,
  teamChoices,
  toggleTeamSelection,
} from '@grandprixpicks/shared/seasonPicksGrid';
import { useConvexConnectionState } from 'convex/react';
import type { FunctionReturnType } from 'convex/server';
import * as Haptics from 'expo-haptics';
import { useState } from 'react';
import { Alert } from 'react-native';

import type { api, ConvexId } from '../../integrations/convex/api';
import type { SeasonPicksEdit } from '../../lib/seasonPicks';
import { Pressable, Text, View } from '../../tw';
import { useEditorScrollToTop } from '../../lib/editorScroll';
import { DraggableTop5 } from '../predict/DraggableTop5';
import { H2HMatchupGrid } from '../predict/H2HMatchupGrid';
import { PrimaryButton } from '../ui/PrimaryButton';

/** `seasonPicks.getSeasonPicksGrid`, the declared grid a season is picked from. */
export type SeasonGrid = FunctionReturnType<
  typeof api.seasonPicks.getSeasonPicksGrid
>;

export type TeamChoice = { team: string; driverId: ConvexId<'drivers'> };

/**
 * The two-step editor behind season picks and default picks: a Top 5, then
 * one driver per team. Mobile's weekend pickers as they are (`DraggableTop5`,
 * `H2HMatchupGrid`), so the three read the same, as web's `PicksEditor` does
 * with its own.
 *
 * Nothing is saved until the second step's button, because both mutations
 * take the whole set: a Top 5 alone is not a season pick.
 */
export function SeasonPicksEditor({
  grid,
  initialTopFive,
  initialSelections,
  top5Title,
  saveLabel,
  errorMessage,
  onSave,
  onCancel,
  onEdit,
  savesOnDevice = false,
  onDraggingChange,
}: {
  grid: SeasonGrid;
  initialTopFive: ReadonlyArray<string>;
  initialSelections: Record<string, string>;
  top5Title: string;
  saveLabel: string;
  /** Shown when the save fails. */
  errorMessage: string;
  onSave: (
    topFive: ConvexId<'drivers'>[],
    choices: TeamChoice[],
  ) => Promise<void>;
  onCancel: () => void;
  /** Every change to the picks, before anything is saved. */
  onEdit?: (edit: SeasonPicksEdit) => void;
  /** The save writes to this device (a guest's draft), so it works offline. */
  savesOnDevice?: boolean;
  /** The modal's scroll locks while a Top 5 row is dragged. */
  onDraggingChange?: (dragging: boolean) => void;
}) {
  const scrollToTop = useEditorScrollToTop();
  const [step, setStep] = useState<'top5' | 'teammates'>('top5');
  const [topFive, setTopFive] = useState<string[]>([...initialTopFive]);
  const [selections, setSelections] =
    useState<Record<string, string>>(initialSelections);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  // Saves refuse to start offline rather than queue (docs/mobile-mvp.md).
  const { isWebSocketConnected } = useConvexConnectionState();

  const matchups = gridAsMatchups(grid);
  const teamsPicked = teamChoices(grid, selections).length;
  const teamsLeft = matchups.length - teamsPicked;

  function changeTopFive(next: string[]) {
    setTopFive(next);
    onEdit?.({ topFive: next, selections });
  }

  function selectTeammate(team: string, driverId: string) {
    const next = toggleTeamSelection(selections, team, driverId);
    setSelections(next);
    onEdit?.({ topFive, selections: next });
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

  const error = failed ? (
    <Text accessibilityRole="alert" className="text-sm text-error">
      {errorMessage}
    </Text>
  ) : null;

  return (
    <View className="mt-1 gap-3.5">
      <View>
        <View className="flex-row items-center justify-between gap-2">
          <Text
            accessibilityRole="header"
            className="text-foreground flex-1 text-lg font-bold"
          >
            {step === 'top5' ? top5Title : 'Team-mates'}
          </Text>
          <Text className="text-xs font-semibold text-accent">
            {step === 'top5' ? 'Step 1 of 2' : 'Step 2 of 2'}
          </Text>
        </View>
        <View className="mt-2 flex-row gap-1">
          <View className="h-1 flex-1 rounded-full bg-accent" />
          <View
            className={`h-1 flex-1 rounded-full ${step === 'top5' ? 'bg-broadcast-edge' : 'bg-accent'}`}
          />
        </View>
      </View>

      {step === 'top5' ? (
        <DraggableTop5
          action={
            <PrimaryButton
              disabled={topFive.length !== 5}
              label="Choose team-mates"
              onPress={() => {
                setStep('teammates');
                scrollToTop();
              }}
            />
          }
          drivers={grid.drivers}
          onChange={changeTopFive}
          onDraggingChange={onDraggingChange}
          picks={topFive}
        />
      ) : (
        <>
          <Text className="text-muted text-sm">
            Pick who finishes ahead in each team. You can skip teams.
          </Text>
          <H2HMatchupGrid
            matchups={matchups}
            mode="interactive"
            onSelect={(team, driverId) => {
              void Haptics.selectionAsync();
              selectTeammate(team, driverId);
            }}
            selections={selections}
          />
          <Text accessibilityLiveRegion="polite" className="text-muted text-sm">
            {teamsPicked} of {matchups.length} teams picked
          </Text>
          {error}
          <PrimaryButton
            disabled={saving}
            label={saving ? 'Saving…' : saveLabel}
            onPress={confirmSave}
          />
          <Pressable
            accessibilityRole="button"
            className="min-h-11 items-center justify-center"
            disabled={saving}
            onPress={() => {
              setStep('top5');
              scrollToTop();
            }}
          >
            <Text className="text-sm font-semibold text-accent">Back</Text>
          </Pressable>
        </>
      )}

      {step === 'top5' ? (
        <Pressable
          accessibilityRole="button"
          className="min-h-11 items-center justify-center"
          onPress={onCancel}
        >
          <Text className="text-muted text-sm font-semibold">Cancel</Text>
        </Pressable>
      ) : null}
    </View>
  );
}
