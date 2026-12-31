import type { TextStyle } from 'react-native';

/** The four loaded faces, by the family name each is registered under. */
export const RUBIK = {
  regular: 'Rubik_400Regular',
  medium: 'Rubik_500Medium',
  bold: 'Rubik_700Bold',
  black: 'Rubik_900Black',
} as const;

/**
 * The face for a CSS weight. A custom font is one file per weight, and Android
 * ignores `fontWeight` on one, so the weight has to pick the file.
 */
export function rubikFamily(weight: TextStyle['fontWeight']): string {
  if (weight === 'bold') {
    return RUBIK.bold;
  }
  if (weight === undefined || weight === null || weight === 'normal') {
    return RUBIK.regular;
  }
  const value = Number(weight);
  if (Number.isNaN(value)) {
    return RUBIK.regular;
  }
  if (value >= 800) {
    return RUBIK.black;
  }
  if (value >= 600) {
    return RUBIK.bold;
  }
  return value >= 500 ? RUBIK.medium : RUBIK.regular;
}

/**
 * What to add to a text style so it is set in Rubik with tabular figures.
 *
 * - An explicit `fontFamily` wins, so icon fonts and one-off faces still work.
 * - The weight is cleared once it has chosen a file: left on, iOS looks for a
 *   heavier sibling and Android smears a fake bold over it.
 * - Text inside text with no weight of its own adds nothing, so it keeps the
 *   weight of the sentence around it.
 */
export function rubikStyle(
  style: TextStyle | null | undefined,
  nested: boolean,
): TextStyle | null {
  const weight = style?.fontWeight;
  if (style?.fontFamily) {
    return style.fontFamily.startsWith('Rubik_') && weight !== undefined
      ? { fontWeight: undefined }
      : null;
  }
  if (nested && weight === undefined) {
    return null;
  }
  return {
    fontFamily: rubikFamily(weight),
    fontWeight: undefined,
    ...(nested || style?.fontVariant
      ? null
      : { fontVariant: ['tabular-nums'] }),
  };
}
