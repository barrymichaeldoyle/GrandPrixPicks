import {
  brandMarkShapes,
  HELMET_VIEW_BOX,
} from '@grandprixpicks/shared/gridArt';

import { SvgShapes } from '../night/SvgShapes';
import { useBlinkOnOpen } from '../night/useBlink';

const SHAPES = brandMarkShapes();

type BrandMarkProps = {
  size?: number;
  /** Blinks once, soon after the app opens. */
  blinks?: boolean;
};

/** The brand mark: the yellow helmet, `size` points across. */
export function BrandMark({ size = 56, blinks = false }: BrandMarkProps) {
  const shut = useBlinkOnOpen(blinks);
  return (
    <SvgShapes
      shapes={SHAPES}
      shut={shut}
      viewBox={HELMET_VIEW_BOX}
      width={size}
    />
  );
}
