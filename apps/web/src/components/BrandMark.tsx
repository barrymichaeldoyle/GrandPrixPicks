import {
  brandMarkShapes,
  HELMET_VIEW_BOX,
} from '@grandprixpicks/shared/gridArt';

import { SvgShapes } from './night/SvgShapes';

type BrandMarkProps = {
  className?: string;
  /** Blinks once after the page loads, and when its link is hovered or focused. */
  blinks?: boolean;
};

/** The brand mark: the yellow helmet. Decoration, so the name goes beside it. */
export function BrandMark({ className = '', blinks = false }: BrandMarkProps) {
  return (
    <svg
      viewBox={HELMET_VIEW_BOX}
      className={blinks ? `brand-blink ${className}` : className}
      aria-hidden="true"
      focusable="false"
    >
      <SvgShapes shapes={brandMarkShapes()} blinkOffset={false} />
    </svg>
  );
}
