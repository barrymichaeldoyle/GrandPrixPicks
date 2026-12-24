import Svg, { Path } from 'react-native-svg';
import { laurelBranch } from '@grandprixpicks/shared/podium';
import { useTypography } from '../../theme/typography';
import { colors } from '../../theme/tokens';
import { Text, View } from '../../tw';
import { Numeral } from './Numeral';

const podiumColors = [
  colors.podiumGold,
  colors.podiumSilver,
  colors.podiumBronze,
];

export function RankMarker({
  rank,
  isViewer,
}: {
  rank: number | null;
  isViewer?: boolean;
}) {
  const { broadcastFontFamily } = useTypography();
  const medal = rank === null ? undefined : podiumColors[rank - 1];
  return (
    <View className="min-h-8 min-w-9 items-center justify-center">
      {medal ? (
        <>
          <Svg
            width={36}
            height={32}
            viewBox="0 0 36 32"
            style={{ position: 'absolute' }}
          >
            <Path d={laurelBranch} fill={medal} />
            <Path
              d={laurelBranch}
              fill={medal}
              transform="translate(36 0) scale(-1 1)"
            />
          </Svg>
          <Text
            maxFontSizeMultiplier={1.1}
            style={{
              fontFamily: broadcastFontFamily,
              fontWeight: broadcastFontFamily ? undefined : '900',
              color: medal,
              fontSize: 17,
              lineHeight: 22,
              paddingRight: 1,
            }}
          >
            {rank}
          </Text>
        </>
      ) : (
        <Numeral variant="small" tone={isViewer ? 'accent' : 'muted'}>
          {rank ?? '–'}
        </Numeral>
      )}
    </View>
  );
}
