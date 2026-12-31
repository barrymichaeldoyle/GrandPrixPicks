import { useState } from 'react';
import { Image, Text, View } from '../../tw';

const SIZES = {
  sm: 24,
  md: 36,
  lg: 48,
} as const;

/** Thinner on the small ones, which would otherwise be mostly outline. */
const OUTLINE = { sm: 2, md: 3, lg: 3 } as const;

type AvatarProps = {
  imageUrl?: string | null;
  name?: string | null;
  size?: keyof typeof SIZES;
};

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) {
    return parts[0]!.slice(0, 2).toUpperCase();
  }
  return (parts[0]![0]! + parts[parts.length - 1]![0]!).toUpperCase();
}

export function Avatar({ imageUrl, name, size = 'md' }: AvatarProps) {
  const [loadedUrl, setLoadedUrl] = useState<string>();
  const px = SIZES[size];
  const fontSize = size === 'sm' ? 9 : size === 'md' ? 13 : 17;

  const initials = name ? getInitials(name) : '?';

  return (
    <View
      className="items-center justify-center overflow-hidden border-ink bg-surface-hover"
      style={{
        width: px,
        height: px,
        borderRadius: px / 2,
        borderWidth: OUTLINE[size],
      }}
    >
      {!imageUrl || loadedUrl !== imageUrl ? (
        <Text className="text-foreground font-black" style={{ fontSize }}>
          {initials}
        </Text>
      ) : null}
      {imageUrl ? (
        <Image
          key={imageUrl}
          onLoad={() => setLoadedUrl(imageUrl)}
          onError={() => setLoadedUrl(undefined)}
          source={{ uri: imageUrl }}
          style={{
            position: 'absolute',
            inset: 0,
          }}
        />
      ) : null}
    </View>
  );
}
