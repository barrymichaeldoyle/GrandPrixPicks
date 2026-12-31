import { Platform } from 'react-native';

/**
 * For a view that fades a drawing made of overlapping parts. iOS fades the
 * group as one picture. Android fades each part, so a helmet shows through the
 * plate in front of it unless the view is drawn off screen first.
 */
export const FADES_AS_ONE =
  Platform.OS === 'android' ? { needsOffscreenAlphaCompositing: true } : null;
