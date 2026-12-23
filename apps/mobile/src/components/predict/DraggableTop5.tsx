import { Ionicons } from '../ui/Ionicons';
import * as Haptics from 'expo-haptics';
import { useLayoutEffect } from 'react';
import { View as RNView } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  type SharedValue,
} from 'react-native-reanimated';

import { compareDriversByTeam } from '@grandprixpicks/shared/teams';

import type { ConvexDoc } from '../../integrations/convex/api';
import { useEditorScrollToTop } from '../../lib/editorScroll';
import {
  displayTeamName,
  getTeamColor,
  getTeamFill,
} from '../../lib/teamColors';
import { colors } from '../../theme/tokens';
import { Pressable, Text, View } from '../../tw';
import { NationalityFlag } from '../ui/FlagImage';
import { Numeral } from '../ui/Numeral';

/**
 * As `listDrivers` returns them: the team for the round that was asked about,
 * and whether the driver is racing it. `racing` is optional so the mock roster
 * in the unconfigured-Convex dev shell still type-checks; absent means racing.
 */
type Driver = ConvexDoc<'drivers'> & {
  team?: string | null;
  racing?: boolean;
  familyName?: string;
  nationality?: string | null;
};

function isRacing(driver: Driver): boolean {
  return driver.racing !== false;
}

type DraggableTop5Props = {
  picks: string[];
  drivers: Driver[];
  onChange: (picks: string[]) => void;
  disabled?: boolean;
  /** Parent scroll should lock while a row is being dragged. */
  onDraggingChange?: (dragging: boolean) => void;
  /** Primary action (Save CTA), rendered between the picks and the pool. */
  action?: React.ReactNode;
};

const MAX_PICKS = 5;
/** Slot height, shared with the P1–P5 rail so the two columns line up. `h-14` is
 * not the same thing: NativeWind's rem is 14px, so it renders 49pt. */
const ROW_HEIGHT = 56;

/*
 * The row's controls fill its height. They were 21pt squares stacked with no
 * gap, half Apple's 44pt minimum and easy to miss: up and down now split the
 * row between them and Remove takes all of it.
 */
const MOVE_BUTTON = { height: ROW_HEIGHT / 2, width: 36 } as const;
const MOVE_HIT_SLOP = { left: 6 } as const;
const REMOVE_BUTTON = { height: ROW_HEIGHT, width: 44 } as const;
/** Same spring the web picker uses for layout (`stiffness: 350, damping: 30`). */
const SPRING = { damping: 30, mass: 1, stiffness: 350 };
/** Matches web `@dnd-kit` PointerSensor `activationConstraint.distance`. */
const ACTIVATION_DISTANCE = 8;

type PickedItem = { driverId: string; driver: Driver; index: number };

/** Stands in for a picked driver this round's roster does not include. */
function unknownDriver(id: string): Driver {
  return {
    _id: id,
    code: '—',
    displayName: 'Driver unavailable',
    racing: false,
  } as unknown as Driver;
}

function driverSurname(driver: Driver): string {
  return driver.familyName || driver.displayName.split(' ').slice(1).join(' ');
}

function arrayMove(items: string[], from: number, to: number): string[] {
  const next = [...items];
  const [moved] = next.splice(from, 1);
  if (moved === undefined) {
    return items;
  }
  next.splice(to, 0, moved);
  return next;
}

function TeamEdge({ team }: { team?: string | null }) {
  return (
    <View
      className="w-[3px] self-stretch"
      style={{ backgroundColor: getTeamColor(team) }}
    />
  );
}

function TeamDot({ team }: { team?: string | null }) {
  return (
    <View
      className="h-[5px] w-[5px] rounded-full"
      style={{ backgroundColor: getTeamColor(team) }}
    />
  );
}

/**
 * The row is a driver the player picked, and a pick wears its team: the
 * number block is filled with the team colour, ink chosen to read on it
 * (same as web `PickRows`).
 */
function DriverPickBadge({ driver }: { driver: Driver }) {
  const { fill, ink } = getTeamFill(driver.team);
  return (
    <View
      className="w-12 shrink-0 items-center justify-center gap-0.5"
      style={{ backgroundColor: fill }}
    >
      {driver.number != null ? (
        <Numeral style={{ color: ink }} variant="small">
          {driver.number}
        </Numeral>
      ) : null}
      <Numeral style={{ color: ink, opacity: 0.75 }} variant="small">
        {driver.code}
      </Numeral>
    </View>
  );
}

function hapticSelection() {
  void Haptics.selectionAsync();
}

function PickedRow({
  item,
  index,
  count,
  disabled,
  dragIndex,
  hoverIndex,
  dragTranslation,
  onMoveUp,
  onMoveDown,
  onRemove,
  onReorder,
  onDraggingChange,
}: {
  item: PickedItem;
  index: number;
  count: number;
  disabled: boolean;
  dragIndex: SharedValue<number>;
  hoverIndex: SharedValue<number>;
  dragTranslation: SharedValue<number>;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onRemove: () => void;
  onReorder: (from: number, to: number) => void;
  onDraggingChange?: (dragging: boolean) => void;
}) {
  const notifyDragging = onDraggingChange;
  const animatedStyle = useAnimatedStyle(() => {
    const from = dragIndex.value;
    if (from === index) {
      return {
        zIndex: 10,
        opacity: 0.6,
        transform: [{ translateY: dragTranslation.value }],
      };
    }
    let shift = 0;
    const to = hoverIndex.value;
    if (from >= 0 && to >= 0 && from !== to) {
      if (from < to && index > from && index <= to) {
        shift = -ROW_HEIGHT;
      } else if (from > to && index >= to && index < from) {
        shift = ROW_HEIGHT;
      }
    }
    return {
      zIndex: 0,
      opacity: 1,
      transform: [{ translateY: withSpring(shift, SPRING) }],
    };
  });

  const pan = Gesture.Pan()
    .enabled(!disabled && count > 1)
    .maxPointers(1)
    .minDistance(ACTIVATION_DISTANCE)
    // `onStart`, not `onBegin`: begin fires on touch-down, so every plain tap
    // on a row toggled the screen's scroll lock and re-rendered it twice.
    .onStart(() => {
      if (notifyDragging) {
        runOnJS(notifyDragging)(true);
      }
      // Reanimated shared values are mutable by design.
      // oxlint-disable-next-line react/immutability
      dragIndex.value = index;
      // oxlint-disable-next-line react/immutability
      hoverIndex.value = index;
      // oxlint-disable-next-line react/immutability
      dragTranslation.value = 0;
      runOnJS(hapticSelection)();
    })
    .onUpdate((event) => {
      // oxlint-disable-next-line react/immutability
      dragTranslation.value = event.translationY;
      const next = Math.round(index + event.translationY / ROW_HEIGHT);
      const clamped = Math.max(0, Math.min(count - 1, next));
      if (clamped !== hoverIndex.value) {
        // oxlint-disable-next-line react/immutability
        hoverIndex.value = clamped;
        runOnJS(hapticSelection)();
      }
    })
    .onEnd(() => {
      const from = dragIndex.value;
      const to = hoverIndex.value;
      // oxlint-disable-next-line react/immutability
      dragTranslation.value = (to - from) * ROW_HEIGHT;
      runOnJS(onReorder)(from, to);
    })
    .onFinalize(() => {
      if (notifyDragging) {
        runOnJS(notifyDragging)(false);
      }
    });

  const handle = (
    <>
      <DriverPickBadge driver={item.driver} />
      <View className="min-w-0 flex-1 justify-center gap-0.5 px-2.5">
        <View className="flex-row items-center gap-2">
          {item.driver.nationality ? (
            <NationalityFlag code={item.driver.nationality} />
          ) : null}
          <Text
            className="text-foreground min-w-0 flex-1 text-[13px] font-medium"
            numberOfLines={1}
          >
            {item.driver.displayName}
          </Text>
        </View>
        {item.driver.racing === false ? (
          <Text className="text-xs text-error" numberOfLines={1}>
            Not racing this round
          </Text>
        ) : item.driver.team ? (
          <View className="flex-row items-center gap-1.5">
            <TeamDot team={item.driver.team} />
            <Text
              className="text-muted min-w-0 flex-1 text-xs"
              numberOfLines={1}
            >
              {displayTeamName(item.driver.team)}
            </Text>
          </View>
        ) : null}
      </View>
    </>
  );

  return (
    <Animated.View
      collapsable={false}
      style={[{ height: ROW_HEIGHT }, animatedStyle]}
    >
      {/* A number, not `h-14`: a rem is 14px here, so that class is 49pt and
          left the row 7pt short of the rail cell beside it. */}
      <View
        className="flex-row items-stretch border-b border-border bg-surface-muted"
        style={{ height: ROW_HEIGHT }}
      >
        {disabled || count <= 1 ? (
          <View className="min-w-0 flex-1 flex-row items-stretch">
            {handle}
          </View>
        ) : (
          <GestureDetector gesture={pan}>
            <RNView
              // Five rows that all said "Drag to reorder" gave VoiceOver no
              // way to tell the picks apart; the action belongs in the hint.
              accessibilityHint="Drag to reorder"
              accessibilityLabel={`P${index + 1}, ${item.driver.displayName}, ${displayTeamName(item.driver.team)}`}
              accessibilityRole="button"
              collapsable={false}
              style={{
                alignItems: 'stretch',
                alignSelf: 'stretch',
                flex: 1,
                flexDirection: 'row',
                minWidth: 0,
              }}
            >
              {handle}
            </RNView>
          </GestureDetector>
        )}
        {!disabled ? (
          <View className="flex-row items-stretch border-l border-border">
            <View>
              <Pressable
                accessibilityLabel={`Move ${item.driver.displayName} up`}
                accessibilityRole="button"
                accessibilityState={{ disabled: index === 0 }}
                className="items-center justify-end pb-0.5"
                disabled={index === 0}
                hitSlop={MOVE_HIT_SLOP}
                onPress={onMoveUp}
                style={{ ...MOVE_BUTTON, opacity: index === 0 ? 0.3 : 1 }}
              >
                <Ionicons color={colors.accent} name="chevron-up" size={14} />
              </Pressable>
              <Pressable
                accessibilityLabel={`Move ${item.driver.displayName} down`}
                accessibilityRole="button"
                accessibilityState={{ disabled: index >= count - 1 }}
                className="items-center justify-start pt-0.5"
                disabled={index >= count - 1}
                hitSlop={MOVE_HIT_SLOP}
                onPress={onMoveDown}
                style={{
                  ...MOVE_BUTTON,
                  opacity: index >= count - 1 ? 0.3 : 1,
                }}
              >
                <Ionicons color={colors.accent} name="chevron-down" size={14} />
              </Pressable>
            </View>
            <Pressable
              accessibilityLabel={`Remove ${item.driver.displayName} from your picks`}
              accessibilityRole="button"
              className="items-center justify-center"
              onPress={onRemove}
              style={REMOVE_BUTTON}
            >
              <Ionicons color={colors.error} name="close" size={16} />
            </Pressable>
          </View>
        ) : null}
      </View>
    </Animated.View>
  );
}

function PoolDriverCard({
  driver,
  pickedPosition,
  poolFull,
  disabled,
  onPress,
}: {
  driver: Driver;
  pickedPosition: number | null;
  poolFull: boolean;
  disabled: boolean;
  onPress: () => void;
}) {
  const picked = pickedPosition !== null;
  const isDisabled = disabled || (!picked && poolFull);
  const surname = driverSurname(driver);
  // Unpicked, the team colour is the 3px bar and the pool stays quiet; the
  // five a player chose wear it as the card's fill (web `DriverPool`).
  const teamFill = picked ? getTeamFill(driver.team) : null;

  return (
    <Pressable
      // Read as the driver, not the code and surname on the card.
      accessibilityLabel={
        picked
          ? `${driver.displayName}, picked at P${pickedPosition}`
          : driver.displayName
      }
      accessibilityRole="button"
      accessibilityState={{ disabled: isDisabled && !picked }}
      className={`min-h-11 flex-row overflow-hidden rounded-sm border ${
        teamFill ? '' : 'border-border bg-surface-elevated'
      }`}
      disabled={isDisabled && !picked}
      onPress={onPress}
      style={
        teamFill
          ? { backgroundColor: teamFill.fill, borderColor: teamFill.fill }
          : { opacity: isDisabled ? 0.4 : 1 }
      }
    >
      {teamFill ? (
        <View className="w-[3px]" />
      ) : (
        <TeamEdge team={driver.team} />
      )}
      <View className="min-w-0 flex-1 justify-center gap-0.5 py-2.5 pr-2 pl-2.5">
        {picked ? (
          // Corner badge on the page colour, so it reads on every team fill.
          <View
            className="rounded-sm bg-page px-1 py-0.5"
            style={{ position: 'absolute', top: 4, right: 4 }}
          >
            <Numeral variant="small">{`P${pickedPosition}`}</Numeral>
          </View>
        ) : null}
        <Numeral
          style={teamFill ? { color: teamFill.ink } : undefined}
          variant="small"
        >
          {driver.code}
        </Numeral>
        {surname ? (
          <Text
            className={`text-xs ${teamFill ? 'opacity-75' : 'text-muted'}`}
            numberOfLines={1}
            style={teamFill ? { color: teamFill.ink } : undefined}
          >
            {surname}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

/**
 * The pool arrives from `listDrivers` in championship order already, computed
 * from this season's results. This exists for the mock roster the
 * unconfigured-Convex dev shell renders, which has no server to sort it, and
 * it shares the web comparator so the two cannot drift.
 */
function sortDrivers(drivers: Driver[]): Driver[] {
  return [...drivers].sort((a, b) => compareDriversByTeam(a, b));
}

/**
 * The picks so far, while there are drivers left to add: five slots of a fixed
 * height, so the pool under them never moves. The full rows used to grow by
 * one per pick, which pushed the next driver down just as a thumb reached for
 * it. Web's `MobilePickSummary` does the same job on a phone.
 */
function PickSummary({
  items,
  onRemove,
}: {
  items: PickedItem[];
  onRemove: (index: number) => void;
}) {
  return (
    <View className="flex-row gap-1.5">
      {Array.from({ length: MAX_PICKS }, (_, index) => {
        const item = items[index];
        if (!item) {
          return (
            <View
              accessibilityLabel={`P${index + 1}, empty`}
              accessible
              className="flex-1 justify-center gap-0.5 rounded-sm border border-dashed border-border px-2"
              key={index}
              style={{ height: ROW_HEIGHT }}
            >
              <Numeral tone="muted" variant="small">{`P${index + 1}`}</Numeral>
              <Numeral tone="muted" variant="small">
                —
              </Numeral>
            </View>
          );
        }
        const { fill, ink } = getTeamFill(item.driver.team);
        const out = !isRacing(item.driver);
        return (
          <Pressable
            accessibilityHint="Removes this pick"
            accessibilityLabel={`P${index + 1}, ${item.driver.displayName}${
              out ? ', not racing this round' : ''
            }`}
            accessibilityRole="button"
            className={`flex-1 justify-center gap-0.5 rounded-sm border px-2 ${
              out ? 'border-error' : 'border-transparent'
            }`}
            key={item.driverId}
            onPress={() => onRemove(index)}
            style={{ backgroundColor: fill, height: ROW_HEIGHT }}
          >
            <Numeral style={{ color: ink, opacity: 0.75 }} variant="small">
              {`P${index + 1}`}
            </Numeral>
            <Numeral style={{ color: ink }} variant="small">
              {item.driver.code}
            </Numeral>
          </Pressable>
        );
      })}
    </View>
  );
}

/** One P-label per filled row: the empty slots are not drawn, see below. */
function TimingRail({ count }: { count: number }) {
  return (
    <View className="border-r border-border bg-surface-muted">
      {[1, 2, 3, 4, 5].slice(0, count).map((n) => (
        <View
          className="w-10 items-center justify-center border-b border-border last:border-b-0"
          key={n}
          style={{ height: ROW_HEIGHT }}
        >
          <Numeral tone="accent" variant="small">
            {`P${n}`}
          </Numeral>
        </View>
      ))}
    </View>
  );
}

export function DraggableTop5({
  picks,
  drivers,
  onChange,
  disabled = false,
  onDraggingChange,
  action,
}: DraggableTop5Props) {
  // The pool only offers drivers in a car this round; the lookup keeps
  // everyone, so a saved pick naming a driver who has since lost their seat
  // still renders in its slot instead of leaving four picks where five were
  // saved.
  const sortedDrivers = sortDrivers(drivers.filter(isRacing));
  const driverMap = new Map<string, Driver>(
    drivers.map((d) => [d._id as string, d]),
  );
  const pickSet = new Set(picks);
  const poolFull = picks.length >= MAX_PICKS;

  // One row per pick, always. A pick whose driver is missing from this round's
  // list (a restored draft naming an FP1-only reserve, say) used to be
  // dropped from the rows but not from `picks`: four rows showed, the pool
  // read as full, and Remove or Move on a row acted on a different pick,
  // because the rows and their handlers counted in different index spaces.
  // It renders as a placeholder the player can remove instead.
  const pickedItems: PickedItem[] = picks.map((id, index) => ({
    driverId: id,
    driver: driverMap.get(id) ?? unknownDriver(id),
    index,
  }));

  // The rows appear with the fifth pick, above a pool that may be scrolled.
  const scrollToTop = useEditorScrollToTop();

  const dragIndex = useSharedValue(-1);
  const hoverIndex = useSharedValue(-1);
  const dragTranslation = useSharedValue(0);

  useLayoutEffect(() => {
    // Reanimated shared values are mutable by design; the React rule cannot
    // distinguish them from ordinary values returned by hooks.
    // oxlint-disable-next-line react/immutability
    dragIndex.value = -1;
    // oxlint-disable-next-line react/immutability
    hoverIndex.value = -1;
    // oxlint-disable-next-line react/immutability
    dragTranslation.value = 0;
  }, [dragIndex, dragTranslation, hoverIndex, picks]);

  function handlePoolTap(driverId: string) {
    if (pickSet.has(driverId)) {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      onChange(picks.filter((id) => id !== driverId));
    } else if (!poolFull) {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      onChange([...picks, driverId]);
      if (picks.length === MAX_PICKS - 1) {
        scrollToTop();
      }
    }
  }

  function handleMove(index: number, direction: 'up' | 'down') {
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= picks.length) {
      return;
    }
    void Haptics.selectionAsync();
    const next = [...picks];
    [next[index], next[targetIndex]] = [next[targetIndex]!, next[index]!];
    onChange(next);
  }

  function handleRemove(index: number) {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onChange(picks.filter((_, i) => i !== index));
  }

  function handleReorder(from: number, to: number) {
    if (from < 0 || to < 0 || from === to) {
      // oxlint-disable-next-line react/immutability
      dragIndex.value = -1;
      // oxlint-disable-next-line react/immutability
      hoverIndex.value = -1;
      // oxlint-disable-next-line react/immutability
      dragTranslation.value = 0;
      return;
    }
    onChange(arrayMove(picks, from, to));
  }

  return (
    <View className="gap-3.5">
      {/* Rows to reorder once there are five to put in order, or once the
          session has locked; until then the fixed-height summary. */}
      {!disabled && !poolFull ? (
        <PickSummary items={pickedItems} onRemove={handleRemove} />
      ) : pickedItems.length > 0 ? (
        <View className="overflow-hidden rounded-xl border border-border bg-surface">
          <View className="flex-row">
            <TimingRail count={pickedItems.length} />
            <View className="min-w-0 flex-1">
              {pickedItems.map((item, index) => (
                <PickedRow
                  count={pickedItems.length}
                  disabled={disabled}
                  dragIndex={dragIndex}
                  dragTranslation={dragTranslation}
                  hoverIndex={hoverIndex}
                  index={index}
                  item={item}
                  key={item.driverId}
                  onDraggingChange={onDraggingChange}
                  onMoveDown={() => handleMove(index, 'down')}
                  onMoveUp={() => handleMove(index, 'up')}
                  onRemove={() => handleRemove(index)}
                  onReorder={handleReorder}
                />
              ))}
            </View>
          </View>
        </View>
      ) : null}

      {/* The primary action sits above the pool so a completed list never
          buries Save beneath a grid of already-dimmed drivers. */}
      {action ?? null}

      {!disabled ? (
        <View className="gap-2.5">
          <Text className="text-muted text-xs">
            {poolFull
              ? 'Drag a row to reorder'
              : `${MAX_PICKS - picks.length} remaining. Tap to add`}
          </Text>
          <View className="-mx-[3px] flex-row flex-wrap">
            {sortedDrivers.map((driver) => {
              const pickIndex = picks.indexOf(driver._id);
              return (
                <View className="w-1/4 p-[3px]" key={driver._id}>
                  <PoolDriverCard
                    disabled={disabled}
                    driver={driver}
                    onPress={() => handlePoolTap(driver._id)}
                    pickedPosition={pickIndex === -1 ? null : pickIndex + 1}
                    poolFull={poolFull}
                  />
                </View>
              );
            })}
          </View>
        </View>
      ) : (
        <View className="flex-row items-center gap-1.5 py-1">
          <Ionicons
            color={colors.textMuted}
            name="lock-closed-outline"
            size={14}
          />
          <Text className="text-muted text-xs">
            Session locked. Picks are read-only.
          </Text>
        </View>
      )}
    </View>
  );
}
