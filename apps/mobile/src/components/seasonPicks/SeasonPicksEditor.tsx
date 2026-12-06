import { useConvexConnectionState } from 'convex/react';
import * as Haptics from 'expo-haptics';
import { useState } from 'react';

import type { ConvexDoc, ConvexId } from '../../integrations/convex/api';
import {
  gridAsMatchups,
  teamChoices,
  toggleTeamSelection,
} from '../../lib/seasonPicks';
import { Pressable, Text, View } from '../../tw';
import { DraggableTop5 } from '../predict/DraggableTop5';
import { H2HMatchupGrid } from '../predict/H2HMatchupGrid';
import { PrimaryButton } from '../ui/PrimaryButton';

/** `seasonPicks.getSeasonPicksGrid`, the declared grid a season is picked from. */
export type SeasonGrid = {
  season: number;
  teams: Array<{
    team: string;
    driver1Id: ConvexId<'drivers'>;
    driver2Id: ConvexId<'drivers'>;
  }>;
  drivers: Array<ConvexDoc<'drivers'>>;
};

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
  /** The modal's scroll locks while a Top 5 row is dragged. */
  onDraggingChange?: (dragging: boolean) => void;
}) {
  const [step, setStep] = useState<'top5' | 'teammates'>('top5');
  const [topFive, setTopFive] = useState<string[]>([...initialTopFive]);
  const [selections, setSelections] =
    useState<Record<string, string>>(initialSelections);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  // Saves refuse to start offline rather than queue (docs/mobile-mvp.md).
  const { isWebSocketConnected } = useConvexConnectionState();

  const matchups = gridAsMatchups(grid);

  async function save() {
    setSaving(true);
    setFailed(false);
    try {
      if (!isWebSocketConnected) {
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
        <Text className="text-xs font-medium text-accent">
          {step === 'top5' ? 'Step 1 of 2' : 'Step 2 of 2'}
        </Text>
        <Text className="text-foreground mt-1 text-lg font-semibold">
          {step === 'top5' ? top5Title : 'Team-mates'}
        </Text>
      </View>

      {step === 'top5' ? (
        <DraggableTop5
          action={
            <PrimaryButton
              disabled={topFive.length !== 5}
              label={
                topFive.length === 5 ? 'Next' : `${5 - topFive.length} left`
              }
              onPress={() => setStep('teammates')}
            />
          }
          drivers={grid.drivers}
          onChange={setTopFive}
          onDraggingChange={onDraggingChange}
          picks={topFive}
        />
      ) : (
        <>
          <Text className="text-muted text-sm">
            Who finishes ahead of their team-mate in the championship? You can
            leave a team out.
          </Text>
          <H2HMatchupGrid
            matchups={matchups}
            mode="interactive"
            onSelect={(team, driverId) => {
              void Haptics.selectionAsync();
              setSelections((previous) =>
                toggleTeamSelection(previous, team, driverId),
              );
            }}
            selections={selections}
          />
          {error}
          <PrimaryButton
            disabled={saving}
            label={saving ? 'Saving…' : saveLabel}
            onPress={() => {
              void save();
            }}
          />
          <Pressable
            accessibilityRole="button"
            className="min-h-11 items-center justify-center"
            disabled={saving}
            onPress={() => setStep('top5')}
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
