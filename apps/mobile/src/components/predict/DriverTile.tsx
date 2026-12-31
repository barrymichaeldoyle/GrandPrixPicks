import type { HelmetMood } from '@grandprixpicks/shared/gridArt';
import { memo } from 'react';
import { View } from 'react-native';

import { getTeamFill } from '../../lib/teamColors';
import { colors } from '../../theme/tokens';
import { Text } from '../../tw';
import { DriverHelmet } from '../night/Helmet';
import { Slab } from '../night/Slab';
import { NationalityFlag } from '../ui/FlagImage';

const PLATE_HEIGHT = 38;
/** How far the helmet stands behind the plate. */
const OVERLAP = 8;
const HELMET = 0.56;
const HELMET_RATIO = 0.92;

/** The tile's measurements, so a helmet can be flown out of it. */
export function driverTileSize(width: number) {
  const helmetWidth = width * HELMET;
  const helmetHeight = helmetWidth * HELMET_RATIO;
  return {
    height: helmetHeight - OVERLAP + PLATE_HEIGHT,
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
            marginBottom: -OVERLAP,
          }}
        >
          <DriverHelmet
            code={code}
            mood={mood}
            size={size.helmetWidth}
            team={team}
          />
          <View style={{ marginBottom: OVERLAP + 1, width: width * 0.36 }}>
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
        radius={11}
        style={{ height: PLATE_HEIGHT }}
      >
        <Text
          className="font-black"
          // Sized from the tile, so it is already as big as it fits.
          maxFontSizeMultiplier={1}
          numberOfLines={1}
          style={{
            color: ink,
            fontSize: Math.min(21, Math.round(width * 0.36)),
            letterSpacing: -0.6,
            lineHeight: 25,
          }}
        >
          {code}
        </Text>
      </Slab>
    </View>
  );
});

/** Six to a row on a phone, eight where there is room. Even, so that
 * team-mates stay side by side. */
export const TILE_GAP = 4;

export function tileGrid(width: number) {
  const columns = width >= 540 ? 8 : 6;
  return {
    columns,
    tileWidth: Math.min(
      80,
      Math.floor((width - TILE_GAP * (columns - 1)) / columns),
    ),
  };
}
