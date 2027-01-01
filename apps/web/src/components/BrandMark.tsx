import {
  brandMarkShapes,
  HELMET_VIEW_BOX,
} from '@grandprixpicks/shared/gridArt';

import { SvgShapes } from './night/SvgShapes';

/** The brand mark: the yellow helmet. Decoration, so the name goes beside it. */
export function BrandMark({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox={HELMET_VIEW_BOX}
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <SvgShapes shapes={brandMarkShapes()} />
    </svg>
  );
}
