import { getCountryCodeForRaceSlug } from '../../lib/raceFlags';
import { Image, View } from '../../tw';

type FlagImageProps = {
  raceSlug: string;
};

export function FlagImage({ raceSlug }: FlagImageProps) {
  const countryCode = getCountryCodeForRaceSlug(raceSlug);

  if (!countryCode) {
    return null;
  }

  return (
    <View className="h-[24px] w-[32px] shrink-0 overflow-hidden rounded-[6px] border-[2.5px] border-ink bg-ink">
      <Image
        source={{ uri: `https://flagcdn.com/w80/${countryCode}.png` }}
        className="h-full w-full"
        resizeMode="cover"
      />
    </View>
  );
}

/** A nationality flag. 4:3 whatever the real flag's shape, in an ink frame. */
export function NationalityFlag({
  code,
  width = 22,
}: {
  code: string;
  width?: number;
}) {
  return (
    <View
      className="shrink-0 overflow-hidden border-ink bg-ink"
      style={{
        borderRadius: width >= 28 ? 5 : 4,
        borderWidth: width >= 28 ? 2.5 : 2,
        height: Math.round(width * 0.75),
        width,
      }}
    >
      <Image
        source={{ uri: `https://flagcdn.com/w80/${code.toLowerCase()}.png` }}
        className="h-full w-full"
        resizeMode="cover"
      />
    </View>
  );
}
