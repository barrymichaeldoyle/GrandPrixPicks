import type { CSSProperties, ReactNode } from 'react';

import { Kerb } from '@/components/night/Kerb';

/**
 * Accent text is chartreuse, which a cream page cannot carry, so inside the
 * reading surface it becomes the heading colour. Buttons have their own token
 * and keep their yellow.
 */
const READING_VARS = {
  '--accent': 'var(--rd-head)',
  '--accent-hover': 'var(--rd-head)',
} as CSSProperties;

/**
 * Long text, between two kerbs: the night stops above it and starts again
 * below. The surface follows the device theme (`rd-*` tokens).
 */
export function ReadingSurface({
  children,
  className = 'max-w-3xl',
}: {
  children: ReactNode;
  /** The text column's width, and any spacing. */
  className?: string;
}) {
  return (
    <div>
      <Kerb />
      <div className="night-read" style={READING_VARS}>
        <div className={`mx-auto w-full px-4 py-10 sm:py-14 ${className}`}>
          {children}
        </div>
      </div>
      <Kerb />
    </div>
  );
}
