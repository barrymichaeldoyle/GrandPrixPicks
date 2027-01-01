import {
  brandMarkShapes,
  HELMET_VIEW_BOX,
} from '@grandprixpicks/shared/gridArt';

import { SvgShapes } from '../night/SvgShapes';

const SHAPES = brandMarkShapes();

/** The brand mark: the yellow helmet, `size` points across. */
export function BrandMark({ size = 56 }: { size?: number }) {
  return <SvgShapes shapes={SHAPES} viewBox={HELMET_VIEW_BOX} width={size} />;
}
