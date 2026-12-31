import { Ionicons } from '../ui/Ionicons';
import * as Haptics from 'expo-haptics';
import type { ReactNode } from 'react';
import { useEffect, useRef, useState } from 'react';
import { Pressable as RNPressable, View as RNView } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { useAnnounceOnIOS } from '../../lib/announce';
import { useArtScale } from '../../lib/useLayoutClass';
import { colors } from '../../theme/tokens';
import { Text, View } from '../../tw';
import { NightButton } from '../night/NightButton';
import { battleLabel, H2HPicksBar } from '../picks/H2HPicksBar';
import type { H2HDuelMatchup } from './H2HDuelQuestion';
import { H2HDuelQuestion } from './H2HDuelQuestion';

/**
 * How long the answered duel stays on screen before the next one replaces it.
 * Same beat as web: long enough to see the pick land, short enough that eleven
 * battles feel like a rhythm rather than a queue.
 */
const ADVANCE_DELAY_MS = 420;

/**
 * The eleven team-mate battles, one at a time. Port of web's `H2HDuelPicker`:
 * the dots are the progress (and the way back to any battle), the two cards
 * ask the question, and a finished card folds down to every call at once.
 */
export function H2HDuelPicker({
  matchups,
  selections,
  onSelect,
  draftHydrated = true,
  topFivePositions,
  inferredMatchupIds,
  disabled = false,
  renderInsight,
}: {
  matchups: ReadonlyArray<H2HDuelMatchup>;
  selections: Record<string, string | undefined>;
  onSelect: (matchupId: string, driverId: string) => void;
  /**
   * Whether the editor has finished restoring any device draft. The picker
   * catches up to that restored progress once; after that the player owns
   * which battle is on screen.
   */
  draftHydrated?: boolean;
  topFivePositions?: Record<string, number | undefined>;
  /**
   * Duels answered by the Top 5 rather than a tap. The sequence steps over
   * them and the bar marks them; tapping a cell still reopens one.
   */
  inferredMatchupIds?: ReadonlySet<string>;
  disabled?: boolean;
  /** The form guide under the duel on screen (`H2HDuelFormGuide`). */
  renderInsight?: (matchup: H2HDuelMatchup) => ReactNode;
}) {
  const reduceMotion = useReducedMotion();
  const scale = useArtScale();
  const firstOpenIndex = (() => {
    const index = matchups.findIndex((matchup) => !selections[matchup._id]);
    return index === -1 ? Math.max(0, matchups.length - 1) : index;
  })();
  const [activeIndex, setActiveIndex] = useState(firstOpenIndex);
  /** A finished card reopened on one battle, or null when folded away. */
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const syncedToDraftRef = useRef(false);

  const selectedCount = matchups.filter(
    (matchup) => selections[matchup._id] !== undefined,
  ).length;
  const previousSelectedCountRef = useRef(selectedCount);
  const complete = matchups.length > 0 && selectedCount === matchups.length;
  const matchup = matchups[activeIndex];
  // Count only the battles the sequence asks, as web does, so the label
  // doesn't skip numbers as it steps over the ones the Top 5 answered.
  const askedIndexes = matchups
    .map((_, index) => index)
    .filter((index) => !inferredMatchupIds?.has(matchups[index]._id));
  const askedPosition = askedIndexes.indexOf(activeIndex);
  const previousAskedIndex = [...askedIndexes]
    .reverse()
    .find((index) => index < activeIndex);

  const collapsed = complete && editingIndex === null;
  const progressLabel = collapsed
    ? 'All team-mate picks made'
    : askedPosition === -1
      ? 'Set from your Top 5'
      : `Team-mate pick ${askedPosition + 1} of ${askedIndexes.length}`;
  // A pick moves on to the next duel by itself; say where it landed.
  useAnnounceOnIOS(matchup ? progressLabel : null);

  useEffect(
    () => () => {
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current);
      }
    },
    [],
  );

  // Drafts load asynchronously, so a 5/11 draft would otherwise sit stranded
  // on battle one. Catch up once, then get out of the way so Previous works.
  useEffect(() => {
    if (!draftHydrated || syncedToDraftRef.current || matchups.length === 0) {
      return;
    }
    syncedToDraftRef.current = true;
    // oxlint-disable-next-line react/set-state-in-effect
    setActiveIndex(firstOpenIndex);
  }, [draftHydrated, firstOpenIndex, matchups.length]);

  // Discarding a restored draft empties the card, so start the sequence over.
  useEffect(() => {
    if (previousSelectedCountRef.current > 0 && selectedCount === 0) {
      // oxlint-disable-next-line react/set-state-in-effect
      setActiveIndex(0);
    }
    previousSelectedCountRef.current = selectedCount;
  }, [selectedCount]);

  function cancelPendingAdvance() {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }

  /** Deliberate navigation always wins over a queued auto-advance. */
  function goTo(index: number) {
    cancelPendingAdvance();
    const next = Math.min(Math.max(index, 0), matchups.length - 1);
    setActiveIndex(next);
    setEditingIndex(next);
  }

  function goToNextOpenMatchup(selectedMatchupId: string) {
    function isOpen(candidate: H2HDuelMatchup) {
      return (
        candidate._id !== selectedMatchupId &&
        selections[candidate._id] === undefined
      );
    }
    const nextAfterCurrent = matchups.findIndex(
      (candidate, index) => index > activeIndex && isOpen(candidate),
    );
    const nextAnywhere = matchups.findIndex(isOpen);
    setActiveIndex(
      nextAfterCurrent !== -1
        ? nextAfterCurrent
        : nextAnywhere !== -1
          ? nextAnywhere
          : Math.min(activeIndex + 1, matchups.length - 1),
    );
  }

  function pick(driverId: string) {
    if (!matchup) {
      return;
    }
    // Re-picking inside the advance window re-arms it rather than being lost.
    onSelect(matchup._id, driverId);
    void Haptics.selectionAsync();

    cancelPendingAdvance();
    // Changing a call on a finished card has nowhere to advance to, so the
    // same beat that would move on folds the card away instead.
    const answered = matchups.every(
      (candidate) =>
        candidate._id === matchup._id ||
        selections[candidate._id] !== undefined,
    );
    if (answered) {
      // Holds the last battle on screen for its winner, like the others.
      setEditingIndex(activeIndex);
    }
    timerRef.current = setTimeout(
      () =>
        answered ? setEditingIndex(null) : goToNextOpenMatchup(matchup._id),
      reduceMotion ? 0 : ADVANCE_DELAY_MS,
    );
  }

  if (!matchup) {
    return null;
  }

  return (
    <View className="gap-4">
      {collapsed ? (
        <>
          <View
            accessibilityLiveRegion="polite"
            className="mt-2 flex-row items-center justify-center gap-2"
          >
            <Ionicons color={colors.accent} name="checkmark" size={22} />
            <Text className="text-foreground text-[17px] font-bold">
              {progressLabel}
            </Text>
          </View>
          <H2HPicksBar
            inferredMatchupIds={inferredMatchupIds}
            matchups={matchups}
            onSelectIndex={disabled ? undefined : goTo}
            selections={selections}
          />
        </>
      ) : (
        <>
          {/* Undo, then one dot per battle: yellow once called, cream when the
              Top 5 called it, a ring round the one on screen. Any dot opens
              its battle. */}
          <View className="flex-row items-center gap-2">
            <View style={{ opacity: previousAskedIndex === undefined ? 0 : 1 }}>
              <NightButton
                accessibilityLabel="Previous"
                disabled={previousAskedIndex === undefined}
                icon="arrow-undo"
                onPress={() => {
                  if (previousAskedIndex !== undefined) {
                    goTo(previousAskedIndex);
                  }
                }}
                size="sm"
                tone="dark"
              />
            </View>
            <View
              accessibilityLiveRegion="polite"
              className="min-w-0 flex-1 flex-row justify-center"
            >
              {matchups.map((candidate, index) => {
                const inferred = Boolean(
                  inferredMatchupIds?.has(candidate._id),
                );
                const called = selections[candidate._id] !== undefined;
                const active = index === activeIndex;
                return (
                  <RNPressable
                    accessibilityLabel={battleLabel({
                      matchup: candidate,
                      index,
                      count: matchups.length,
                      selectedId: selections[candidate._id],
                      inferred,
                    })}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    disabled={disabled}
                    key={candidate._id}
                    onPress={() => goTo(index)}
                    style={{
                      alignItems: 'center',
                      flex: 1,
                      height: 44,
                      justifyContent: 'center',
                      maxWidth: 30 * scale,
                    }}
                  >
                    <RNView
                      style={{
                        backgroundColor: inferred
                          ? colors.text
                          : called
                            ? colors.accent
                            : colors.edge,
                        borderColor: active ? colors.text : colors.ink,
                        borderRadius: 99,
                        borderWidth: 3,
                        height: (active ? 22 : 16) * scale,
                        width: (active ? 22 : 16) * scale,
                      }}
                    />
                  </RNPressable>
                );
              })}
            </View>
            {/* As wide as the button, so the dots sit in the middle. */}
            <View className="w-[44px]" />
          </View>
          <H2HDuelQuestion
            disabled={disabled}
            insight={renderInsight?.(matchup)}
            matchup={matchup}
            onPick={pick}
            selectedDriverId={selections[matchup._id]}
            topFivePositions={topFivePositions}
          />
        </>
      )}
    </View>
  );
}
