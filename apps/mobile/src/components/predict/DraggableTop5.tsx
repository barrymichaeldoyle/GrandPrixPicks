import * as Haptics from 'expo-haptics';
import type { ReactNode } from 'react';
import { useEffect, useLayoutEffect, useState } from 'react';
import {
  Pressable as RNPressable,
  useWindowDimensions,
  View as RNView,
} from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  Easing,
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { compareDriversByTeam } from '@grandprixpicks/shared/teams';

import type { ConvexDoc } from '../../integrations/convex/api';
import { announce } from '../../lib/announce';
import { EDITOR_CHROME_HEIGHT } from '../../lib/editorScroll';
import { displayTeamName } from '../../lib/teamColors';
import { useColumnWidth, useLayoutClass } from '../../lib/useLayoutClass';
import { colors } from '../../theme/tokens';
import { Text, View } from '../../tw';
import { FADES_AS_ONE } from '../night/fade';
import { PodiumSlot } from '../night/Podium';
import { Ionicons } from '../ui/Ionicons';
import { DriverTile, driverTileSize, TILE_GAP, tileGrid } from './DriverTile';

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
  /** Parent scroll should lock while a driver is being dragged. */
  onDraggingChange?: (dragging: boolean) => void;
  /** The one button, under the tray. */
  action?: ReactNode;
  /** Height of anything the editor shows above the podium. */
  reservedHeight?: number;
};

const MAX_PICKS = 5;
const SLOT_GAP = 6;
/** Block heights from first to fifth at full size. */
const BLOCKS = [156, 142, 130, 119, 110];
/** Wider than any phone's slot. */
const PHONE_SLOT = 84;
/** A block needs this much for its number, code and flag. */
const MIN_BLOCK = 100;
/** The editor's own padding, the gaps between the parts, and the button. */
const SIDE_PADDING = 16;
const PODIUM_GAP = 16;
const TRAY_ROW_GAP = 5;
const BUTTON_AND_GAPS = 68 + 16 + 24;

const SPRING = { damping: 30, mass: 1, stiffness: 350 };
/** Matches web `@dnd-kit` PointerSensor `activationConstraint.distance`. */
const ACTIVATION_DISTANCE = 8;
const FLIGHT_MS = 300;

type PickedItem = { driverId: string; driver: Driver; index: number };

/** Where a helmet starts from, measured from the slot it lands in. */
type Flight = { driverId: string; dx: number; dy: number; scale: number };

/** Stands in for a picked driver this round's roster does not include. */
function unknownDriver(id: string): Driver {
  return {
    _id: id,
    code: '—',
    displayName: 'Driver unavailable',
    racing: false,
  } as unknown as Driver;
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

function hapticSelection() {
  void Haptics.selectionAsync();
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

/** The helmet's hop from the tray to its block. Plays once, on mount. */
function LandingHelmet({
  flight,
  children,
}: {
  flight: Flight | null;
  children: ReactNode;
}) {
  const progress = useSharedValue(flight ? 0 : 1);
  const squash = useSharedValue(0);
  // Fixed at mount: a later pick must not move this helmet's start.
  const [from] = useState(flight);

  useEffect(() => {
    if (!from) {
      return;
    }
    progress.set(
      withTiming(1, {
        duration: FLIGHT_MS,
        easing: Easing.bezier(0.3, 0.6, 0.4, 1),
      }),
    );
    squash.set(
      withDelay(
        FLIGHT_MS - 40,
        withSequence(
          withTiming(1, { duration: 90 }),
          withSpring(0, { damping: 9, stiffness: 320 }),
        ),
      ),
    );
  }, [from, progress, squash]);

  const style = useAnimatedStyle(() => {
    const left = 1 - progress.value;
    const scale = from ? from.scale + (1 - from.scale) * progress.value : 1;
    return {
      transform: [
        { translateX: (from?.dx ?? 0) * left },
        {
          translateY:
            (from?.dy ?? 0) * left -
            (from ? 26 * Math.sin(Math.PI * progress.value) : 0) +
            squash.value * 5,
        },
        { scaleX: scale * (1 + squash.value * 0.12) },
        { scaleY: scale * (1 - squash.value * 0.14) },
      ],
    };
  });

  return <Animated.View style={style}>{children}</Animated.View>;
}

/**
 * One place on the podium, empty or not. It stays mounted for as long as the
 * editor does: unmounting a gesture detector under the finger that emptied it
 * swallowed the next tap anywhere on the screen.
 */
function PodiumPlace({
  item,
  next,
  index,
  count,
  disabled,
  width,
  height,
  scale,
  flight,
  dragIndex,
  hoverIndex,
  dragTranslation,
  onMove,
  onRemove,
  onReorder,
  onDraggingChange,
}: {
  item: PickedItem | undefined;
  /** The next pick lands here. */
  next: boolean;
  index: number;
  count: number;
  disabled: boolean;
  width: number;
  height: number;
  /** Of what is written on the block. */
  scale: number;
  flight: Flight | null;
  dragIndex: SharedValue<number>;
  hoverIndex: SharedValue<number>;
  dragTranslation: SharedValue<number>;
  onMove: (index: number, direction: -1 | 1) => void;
  onRemove: (index: number) => void;
  onReorder: (from: number, to: number) => void;
  onDraggingChange?: (dragging: boolean) => void;
}) {
  const notifyDragging = onDraggingChange;
  const step = width + SLOT_GAP;
  const animatedStyle = useAnimatedStyle(() => {
    const from = dragIndex.value;
    if (from === index) {
      return {
        zIndex: 10,
        transform: [
          { translateX: dragTranslation.value },
          { translateY: -10 },
          { rotate: '-4deg' },
        ],
      };
    }
    let shift = 0;
    const to = hoverIndex.value;
    if (from >= 0 && to >= 0 && from !== to) {
      if (from < to && index > from && index <= to) {
        shift = -step;
      } else if (from > to && index >= to && index < from) {
        shift = step;
      }
    }
    return {
      zIndex: 0,
      transform: [
        // Off a drag there is nothing to slide back from: the picks have
        // already been put in their new order.
        { translateX: from < 0 ? 0 : withSpring(shift, SPRING) },
        { translateY: 0 },
        { rotate: '0deg' },
      ],
    };
  });

  const pan = Gesture.Pan()
    .enabled(!disabled && item !== undefined && count > 1)
    .maxPointers(1)
    // Sideways only, so a phone too short for the whole editor still scrolls.
    .activeOffsetX([-ACTIVATION_DISTANCE, ACTIVATION_DISTANCE])
    // `onStart`, not `onBegin`: begin fires on touch-down, so every plain tap
    // toggled the screen's scroll lock and re-rendered it twice.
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
      dragTranslation.value = event.translationX;
      const next = Math.round(index + event.translationX / step);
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
      dragTranslation.value = (to - from) * step;
      runOnJS(onReorder)(from, to);
    })
    .onFinalize(() => {
      if (notifyDragging) {
        runOnJS(notifyDragging)(false);
      }
    });

  const driver = item?.driver;
  const editable = !disabled && driver !== undefined;
  // A plain press, not a gesture-handler tap. A drag cancels it by itself.
  const slot = (
    <RNPressable
      accessibilityActions={
        editable
          ? [
              ...(index > 0 ? [{ name: 'earlier', label: 'Move up' }] : []),
              ...(index < count - 1
                ? [{ name: 'later', label: 'Move down' }]
                : []),
            ]
          : undefined
      }
      accessibilityHint={editable ? 'Removes this pick' : undefined}
      accessibilityLabel={
        driver
          ? [
              `P${index + 1}`,
              driver.displayName,
              displayTeamName(driver.team),
              isRacing(driver) ? null : 'not racing this round',
            ]
              .filter(Boolean)
              .join(', ')
          : `P${index + 1}, empty`
      }
      accessibilityRole={editable ? 'button' : 'text'}
      accessible
      collapsable={false}
      disabled={!editable}
      onAccessibilityAction={({ nativeEvent }) => {
        if (nativeEvent.actionName === 'earlier') {
          onMove(index, -1);
        } else if (nativeEvent.actionName === 'later') {
          onMove(index, 1);
        }
      }}
      onPress={() => onRemove(index)}
    >
      <RNView pointerEvents="none">
        <PodiumSlot
          driver={driver}
          height={height}
          position={index + 1}
          scale={scale}
          renderHelmet={(helmet) => (
            <LandingHelmet flight={flight} key={item?.driverId}>
              {helmet}
            </LandingHelmet>
          )}
          state={driver ? 'filled' : next ? 'next' : 'empty'}
        />
      </RNView>
    </RNPressable>
  );

  return (
    <Animated.View collapsable={false} style={[{ width }, animatedStyle]}>
      <GestureDetector gesture={pan}>{slot}</GestureDetector>
    </Animated.View>
  );
}

/**
 * The Top 5 picker: five podium blocks over the whole grid as a tray of
 * helmets. Tap a helmet and it hops onto the next block, tap a block to take
 * the driver off, drag a block sideways to reorder.
 *
 * Every size is worked out from the window before anything is drawn, so it
 * fits one phone screen and a pick moves nothing: the blocks, the tray and the
 * button hold their places from the first tap to the fifth.
 */
export function DraggableTop5({
  picks,
  drivers,
  onChange,
  disabled = false,
  onDraggingChange,
  action,
  reservedHeight = 0,
}: DraggableTop5Props) {
  const window = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  const [flight, setFlight] = useState<Flight | null>(null);

  // The pool only offers drivers in a car this round; the lookup keeps
  // everyone, so a saved pick naming a driver who has since lost their seat
  // still renders in its slot instead of leaving four picks where five were
  // saved.
  const sortedDrivers = sortDrivers(drivers.filter(isRacing));
  const driverMap = new Map<string, Driver>(
    drivers.map((d) => [d._id as string, d]),
  );
  const poolFull = picks.length >= MAX_PICKS;

  // One block per pick, always. A pick whose driver is missing from this
  // round's list (a restored draft naming an FP1-only reserve, say) renders as
  // a placeholder the player can remove, so the blocks and their handlers
  // always count in the same index space as `picks`.
  const pickedItems: PickedItem[] = picks.map((id, index) => ({
    driverId: id,
    driver: driverMap.get(id) ?? unknownDriver(id),
    index,
  }));
  const notRacing = pickedItems.filter((item) => !isRacing(item.driver));

  const width = useColumnWidth() - SIDE_PADDING * 2;
  const phone = useLayoutClass() === 'compact';
  const slotWidth = (width - SLOT_GAP * (MAX_PICKS - 1)) / MAX_PICKS;
  const slotHelmetWidth = slotWidth * 0.9;
  /** The helmet, less the 9 points of it that stand behind the block. */
  const slotHelmetHeight = slotHelmetWidth * 0.92;

  /** The tray in rows of `perRow`, and the height it leaves for the blocks. */
  function trayOf(perRow: 6 | 8) {
    const { columns, tileWidth } = tileGrid(width, perRow);
    const tile = driverTileSize(tileWidth);
    const rows = Math.ceil(sortedDrivers.length / columns);
    const trayHeight = rows * tile.height + (rows - 1) * TRAY_ROW_GAP;
    const room =
      window.height -
      insets.top -
      insets.bottom -
      EDITOR_CHROME_HEIGHT -
      reservedHeight -
      (slotHelmetHeight - 9) -
      trayHeight -
      PODIUM_GAP -
      BUTTON_AND_GAPS;
    return { columns, tileWidth, tile, room };
  }
  // Big tiles where there is height for them under full-size blocks.
  const sixes = trayOf(6);
  const { columns, tileWidth, tile, room } =
    phone || sixes.room >= BLOCKS[0]! ? sixes : trayOf(8);
  // A slot is never wider than this on a phone, so there it stays 1.
  const slotScale = Math.max(1, slotWidth / PHONE_SLOT);
  const blockScale = Math.min(
    1.15 * slotScale,
    Math.max(0.64, room / BLOCKS[0]!),
  );
  const blocks = BLOCKS.map((height) =>
    Math.max(MIN_BLOCK, Math.round(height * blockScale)),
  );
  const textScale = Math.max(1, Math.min(slotScale, blocks[4]! / BLOCKS[4]!));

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

  /** From a helmet in the tray to the slot it is about to fill. */
  function flightTo(driverId: string, slot: number): Flight {
    const at = sortedDrivers.findIndex((driver) => driver._id === driverId);
    const row = Math.floor(at / columns);
    const inRow = Math.min(columns, sortedDrivers.length - row * columns);
    const rowWidth = inRow * tileWidth + (inRow - 1) * TILE_GAP;
    const fromX =
      (width - rowWidth) / 2 +
      (at % columns) * (tileWidth + TILE_GAP) +
      tile.helmetX;
    const fromY =
      PODIUM_GAP + row * (tile.height + TRAY_ROW_GAP) + tile.helmetY;
    const toX = slot * (slotWidth + SLOT_GAP) + slotWidth / 2;
    const toY = -(blocks[slot]! - 9) - slotHelmetHeight / 2;
    return {
      driverId,
      dx: fromX - toX,
      dy: fromY - toY,
      scale: tile.helmetWidth / slotHelmetWidth,
    };
  }

  function handlePoolTap(driver: Driver) {
    const at = picks.indexOf(driver._id);
    if (at !== -1) {
      handleRemove(at);
      return;
    }
    if (poolFull) {
      return;
    }
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setFlight(reduceMotion ? null : flightTo(driver._id, picks.length));
    announce(`${driver.displayName}, P${picks.length + 1}`);
    onChange([...picks, driver._id]);
  }

  function handleMove(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= picks.length) {
      return;
    }
    void Haptics.selectionAsync();
    announce(`${pickedItems[index]?.driver.displayName}, P${target + 1}`);
    onChange(arrayMove(picks, index, target));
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
    <View className="grow justify-end">
      {/* Over the tray, because a helmet flies up out of it. */}
      <View
        className="flex-row items-end self-center"
        style={{ gap: SLOT_GAP, width, zIndex: 2 }}
      >
        {Array.from({ length: MAX_PICKS }, (_, index) => {
          const item = pickedItems[index];
          return (
            <PodiumPlace
              count={pickedItems.length}
              disabled={disabled}
              dragIndex={dragIndex}
              dragTranslation={dragTranslation}
              flight={
                item && flight?.driverId === item.driverId ? flight : null
              }
              height={blocks[index]!}
              hoverIndex={hoverIndex}
              index={index}
              item={item}
              key={index}
              next={index === picks.length && !disabled}
              onDraggingChange={onDraggingChange}
              onMove={handleMove}
              onRemove={handleRemove}
              onReorder={handleReorder}
              scale={textScale}
              width={slotWidth}
            />
          );
        })}
      </View>

      {notRacing.length > 0 ? (
        <Text className="text-foreground mt-2 text-center text-[14px] font-bold">
          {notRacing.map((item) => item.driver.code).join(', ')} not racing this
          round
        </Text>
      ) : null}

      {disabled ? (
        <View className="grow items-center justify-center gap-2 py-8">
          <Ionicons color={colors.textSoft} name="lock-closed" size={28} />
          <Text className="text-foreground text-[17px] font-bold">
            Session locked
          </Text>
        </View>
      ) : (
        <>
          <View
            className="flex-row flex-wrap justify-center self-center"
            style={{
              columnGap: TILE_GAP,
              marginTop: PODIUM_GAP,
              rowGap: TRAY_ROW_GAP,
              width,
            }}
          >
            {sortedDrivers.map((driver) => {
              const at = picks.indexOf(driver._id);
              const picked = at !== -1;
              const shut = poolFull && !picked;
              return (
                <RNPressable
                  {...(picked || shut ? FADES_AS_ONE : null)}
                  // Read as the driver, not the code on the plate.
                  accessibilityLabel={
                    picked
                      ? `${driver.displayName}, picked at P${at + 1}`
                      : driver.displayName
                  }
                  accessibilityRole="button"
                  accessibilityState={{ disabled: shut, selected: picked }}
                  disabled={shut}
                  key={driver._id}
                  onPress={() => handlePoolTap(driver)}
                  style={({ pressed }) => ({
                    opacity: picked ? 0.2 : shut ? 0.5 : 1,
                    transform: [
                      { scale: pressed && !reduceMotion && !picked ? 0.88 : 1 },
                    ],
                  })}
                >
                  <DriverTile
                    code={driver.code}
                    nationality={driver.nationality}
                    team={driver.team}
                    width={tileWidth}
                  />
                </RNPressable>
              );
            })}
          </View>
          <View className="mt-4">{action}</View>
        </>
      )}
    </View>
  );
}
