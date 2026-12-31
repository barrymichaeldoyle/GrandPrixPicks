const BLINK_SECONDS = 4.4;

/** Staggers blinking so a row of helmets never blinks as one. */
export function blinkOffset(seed: string): number {
  let value = 0;
  for (let index = 0; index < seed.length; index += 1) {
    value = (value * 31 + seed.charCodeAt(index)) % 4400;
  }
  return Math.round((value / 4400) * BLINK_SECONDS * 100) / 100;
}
