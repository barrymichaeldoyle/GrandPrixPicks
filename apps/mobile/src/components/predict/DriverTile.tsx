import type { HelmetMood } from '@grandprixpicks/shared/gridArt';
import { memo } from 'react';
import { View } from 'react-native';

import { getTeamFill } from '../../lib/teamColors';
import { colors } from '../../theme/tokens';
import { Text } from '../../tw';
import { DriverHelmet } from '../night/Helmet';
import { Slab } from '../night/Slab';
import { NationalityFlag } from '../ui/FlagImage';

/** The plate, and how far the helmet stands behind it, on a phone. */
const PLATE_HEIGHT = 38;
const OVERLAP = 8;
/** Wider than any phone's tile. Past it the plate grows with the tile. */
const PHONE_TILE = 72;
const HELMET = 0.56;
const HELMET_RATIO = 0.92;

/** The tile's measurements, so a helmet can be flown out of it. */
export function driverTileSize(width: number) {
  const helmetWidth = width * HELMET;
  const helmetHeight = helmetWidth * HELMET_RATIO;
  const scale = Math.max(1, width / PHONE_TILE);
  const overlap = OVERLAP * scale;
  const plateHeight = Math.round(PLATE_HEIGHT * scale);
  return {
    scale,
    overlap,
    plateHeight,
    height: helmetHeight - overlap + plateHeight,
    helmetWidth,
    /** Centre of the helmet, from the tile's top left corner. */
    helmetX: (width - helmetWidth - width * 0.36) / 2 + helmetWidth / 2,
    helmetY: helmetHeight / 2,
  };
}

/**
 * A driver in the tray: helmet and flag standing behind a big code plate. The
 * tray, the duels on a saved card and the season picks all use it. Without a
 * driver it is an empty plate, saying `code` quietly.
 */
export const DriverTile = memo(function DriverTile({
  code,
  team,
  nationality,
  width,
  mood,
  empty = false,
}: {
  code: string;
  team?: string | null;
  nationality?: string | null;
  width: number;
  mood?: HelmetMood;
  empty?: boolean;
}) {
  const { fill, ink } = empty
    ? { fill: colors.surfaceMuted, ink: colors.textMuted }
    : getTeamFill(team);
  const size = driverTileSize(width);
  return (
    <View style={{ height: size.height, justifyContent: 'flex-end', width }}>
      {empty ? null : (
        <View
          style={{
            alignItems: 'flex-end',
            flexDirection: 'row',
            justifyContent: 'center',
            marginBottom: -size.overlap,
          }}
        >
          <DriverHelmet
            code={code}
            mood={mood}
            size={size.helmetWidth}
            team={team}
          />
          <View style={{ marginBottom: size.overlap + 1, width: width * 0.36 }}>
            {nationality ? (
              <NationalityFlag
                code={nationality}
                width={Math.round(width * 0.36)}
              />
            ) : null}
          </View>
        </View>
      )}
      <Slab
        borderWidth={3}
        color={fill}
        depth={4}
        faceStyle={{ alignItems: 'center', justifyContent: 'center' }}
        radius={11 * size.scale}
        style={{ height: size.plateHeight }}
      >
        <Text
          className="font-black"
          // Sized from the tile, so it is already as big as it fits.
          maxFontSizeMultiplier={1}
          numberOfLines={1}
          style={{
            color: ink,
            fontSize: Math.min(21 * size.scale, Math.round(width * 0.36)),
            letterSpacing: -0.6,
            lineHeight: 25 * size.scale,
          }}
        >
          {code}
        </Text>
      </Slab>
    </View>
  );
});

export const TILE_GAP = 4;
const MAX_TILE = 118;

/** Six to a row. The picker asks for eight in a big window with little height.
 * Always even, so that team-mates stay side by side. */
export function tileGrid(width: number, columns: 6 | 8 = 6) {
  return {
    columns,
    tileWidth: Math.min(
      MAX_TILE,
      Math.floor((width - TILE_GAP * (columns - 1)) / columns),
    ),
  };
}
