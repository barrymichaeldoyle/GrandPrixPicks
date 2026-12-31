import type { HelmetOptions } from '@grandprixpicks/shared/gridArt';
import { HELMET_VIEW_BOX, helmetShapes } from '@grandprixpicks/shared/gridArt';

import { blinkOffset } from './blinkOffset';
import { SvgShapes } from './SvgShapes';

export type HelmetProps = HelmetOptions & {
  /** Staggers the blink. Helmets shown together should differ. */
  seed?: string;
  /** Off in long lists, where dozens of eyes would animate at once. */
  blink?: boolean;
  /** Sizing only: the drawing fills its box. */
  className?: string;
};

export function Helmet({
  seed = '',
  blink = true,
  className = '',
  ...options
}: HelmetProps) {
  return (
    <svg
      viewBox={HELMET_VIEW_BOX}
      className={`night-svg ${className}`}
      aria-hidden="true"
      focusable="false"
    >
      <SvgShapes
        shapes={helmetShapes(options)}
        blinkOffset={blink && blinkOffset(seed)}
      />
    </svg>
  );
}
