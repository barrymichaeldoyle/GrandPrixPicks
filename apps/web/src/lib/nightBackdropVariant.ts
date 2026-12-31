import type { NightBackdropVariant } from '@/components/night/NightBackdrop';

/** Home and the race pages open on a scene; everything else is mostly text. */
export function nightBackdropVariant(pathname: string): NightBackdropVariant {
  return pathname === '/' || /^\/races\/[^/]+\/?$/.test(pathname)
    ? 'full'
    : 'quiet';
}
