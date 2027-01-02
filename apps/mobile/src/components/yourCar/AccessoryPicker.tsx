import type { AccessoryId } from '@grandprixpicks/shared/accessories';
import {
  accessoryShelf,
  findAccessory,
} from '@grandprixpicks/shared/accessories';
import {
  HELMET_VIEW_BOX,
  helmetShapes,
  silhouetteShapes,
} from '@grandprixpicks/shared/gridArt';
import type { ReactNode } from 'react';
import { useState } from 'react';
// The raw Pressable: a tile's look comes from `pressed`, not from a class.
import { Pressable as NativePressable } from 'react-native';

import { colors } from '../../theme/tokens';
import { Text, View } from '../../tw';
import type { NightPlayer } from '../night/Helmet';
import { PlayerHelmet } from '../night/Helmet';
import { Slab } from '../night/Slab';
import { SvgShapes } from '../night/SvgShapes';

const COLUMNS = 4;
const TILE_PADDING = 4;

/**
 * Everything a player can wear, on their own helmet. What they have not earned
 * is a silhouette, and tapping it rings it softly and says how to earn it. The
 * bright ring stays on what they have on, which says how they earned it.
 */
export function AccessoryPicker({
  player,
  owned,
  worn,
  onWear,
}: {
  player: NightPlayer;
  /** Undefined while loading. */
  owned: readonly AccessoryId[] | undefined;
  worn: string | null;
  onWear: (accessory: AccessoryId | null) => void;
}) {
  const [asked, setAsked] = useState<AccessoryId | null>(null);
  if (!owned) {
    return <View className="min-h-[230px]" />;
  }
  const question = findAccessory(asked);
  const wearing = findAccessory(worn);
  const caption = question
    ? { label: question.label, detail: question.how }
    : wearing && { label: wearing.label, detail: wearing.reason };

  /** A second tap goes back to what is being worn. */
  function ask(accessory: AccessoryId) {
    setAsked(asked === accessory ? null : accessory);
  }

  function choose(accessory: AccessoryId | null) {
    setAsked(null);
    onWear(accessory);
  }

  const tiles = [
    <Tile
      chosen={worn === null}
      key="none"
      label="None"
      onPress={() => choose(null)}
    >
      <PlayerHelmet player={{ ...player, accessory: null }} size="76%" />
    </Tile>,
    ...accessoryShelf(owned).map(({ id, label, how, earned }) =>
      earned ? (
        <Tile
          chosen={worn === id}
          key={id}
          label={label}
          onPress={() => choose(id)}
        >
          <PlayerHelmet player={{ ...player, accessory: id }} size="76%" />
        </Tile>
      ) : (
        <Tile
          key={id}
          label={`${label}, not earned yet. ${how}`}
          asked={asked === id}
          onPress={() => ask(id)}
        >
          <SvgShapes
            shapes={silhouetteShapes(
              helmetShapes({ fill: colors.ink, accessory: id }),
              colors.ink,
            )}
            viewBox={HELMET_VIEW_BOX}
            width="76%"
          />
        </Tile>
      ),
    ),
  ];
  const rows = Array.from(
    { length: Math.ceil(tiles.length / COLUMNS) },
    (_, row) => tiles.slice(row * COLUMNS, (row + 1) * COLUMNS),
  );

  return (
    <View className="mt-4 mb-3 gap-[5px]">
      {rows.map((row, index) => (
        <View className="flex-row gap-[5px]" key={index}>
          {row}
          {/* A short last row keeps its tiles the size of the others. */}
          {Array.from({ length: COLUMNS - row.length }, (_, gap) => (
            <View
              key={`gap-${gap}`}
              style={{ flex: 1, padding: TILE_PADDING }}
            />
          ))}
        </View>
      ))}
      {/* Always there, so a tap on a silhouette moves nothing. */}
      <View
        accessibilityLiveRegion="polite"
        className="mt-1 min-h-[44px] items-center justify-center"
      >
        <Text className="text-foreground text-center text-[16px] font-black">
          {caption?.label ?? ''}
        </Text>
        {caption ? (
          <Text className="text-muted text-center text-[15px] font-bold">
            {caption.detail}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

function Tile({
  label,
  chosen,
  asked,
  onPress,
  children,
}: {
  label: string;
  /** Left out for one that cannot be worn yet. */
  chosen?: boolean;
  /** Left out for one that can be worn. True while it says how to earn it. */
  asked?: boolean;
  onPress: () => void;
  children: ReactNode;
}) {
  return (
    <NativePressable
      accessibilityLabel={label}
      accessibilityRole={chosen === undefined ? 'button' : 'radio'}
      accessibilityState={
        chosen === undefined ? { expanded: asked } : { checked: chosen }
      }
      onPress={onPress}
      // The cream ring is drawn in this padding, so choosing moves nothing.
      style={{
        aspectRatio: 1,
        backgroundColor: chosen
          ? colors.text
          : asked
            ? `${colors.textMuted}99`
            : 'transparent',
        borderRadius: 19,
        flex: 1,
        padding: TILE_PADDING,
      }}
    >
      {({ pressed }) => (
        <Slab
          color={colors.panel}
          depth={7}
          pressed={pressed}
          radius={16}
          style={{ flex: 1 }}
        >
          <View className="flex-1 items-center justify-center">{children}</View>
        </Slab>
      )}
    </NativePressable>
  );
}
