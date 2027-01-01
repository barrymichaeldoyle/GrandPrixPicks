import { splitDriverName } from '@grandprixpicks/shared/driverName';
import { View as RNView } from 'react-native';

import { Text } from '../../tw';
import { NationalityFlag } from './FlagImage';

/**
 * A driver's full name on two rows, first name over surname, with a flag as
 * tall as both. The same as web's `DriverNameStack`.
 */
export function DriverNameStack({
  name,
  nationality,
  color,
  fontSize,
}: {
  name: string;
  nationality?: string | null;
  color: string;
  fontSize: number;
}) {
  const { first, last } = splitDriverName(name);
  const lineHeight = Math.round(fontSize * 1.18);
  return (
    <RNView
      style={{
        alignItems: 'center',
        flexDirection: 'row',
        gap: Math.round(fontSize * 0.4),
        maxWidth: '100%',
      }}
    >
      {nationality ? (
        <NationalityFlag
          code={nationality}
          width={Math.round((lineHeight * 2 * 4) / 3)}
        />
      ) : null}
      <RNView style={{ flexShrink: 1 }}>
        {(first ? [first, last] : [last]).map((row) => (
          <Text
            className="font-bold"
            key={row}
            maxFontSizeMultiplier={1.1}
            numberOfLines={1}
            style={{ color, fontSize, lineHeight }}
          >
            {row}
          </Text>
        ))}
      </RNView>
    </RNView>
  );
}
