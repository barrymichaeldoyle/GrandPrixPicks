import { useEffect, useState } from 'react';
import { useReducedMotion } from 'react-native-reanimated';

const EVERY_MS = 4400;
const SHUT_MS = 110;

/** Spreads helmets out, so a row of them does not blink as one. */
let nextOffset = 0;

/**
 * True for a moment every few seconds. A timer and two renders of one small
 * drawing, so it is for the few big helmets on a screen and not for a list.
 */
export function useBlink(enabled: boolean): boolean {
  const reduceMotion = useReducedMotion();
  const [shut, setShut] = useState(false);
  const running = enabled && !reduceMotion;

  useEffect(() => {
    if (!running) {
      return;
    }
    nextOffset = (nextOffset + 1370) % EVERY_MS;
    let timer: ReturnType<typeof setTimeout>;
    function open() {
      setShut(false);
      timer = setTimeout(close, EVERY_MS);
    }
    function close() {
      setShut(true);
      timer = setTimeout(open, SHUT_MS);
    }
    timer = setTimeout(close, nextOffset);
    return () => {
      clearTimeout(timer);
      setShut(false);
    };
  }, [running]);

  return running && shut;
}

const FIRST_BLINK_MS = 1200;

/** Set once the logo has blinked, so it does so once each time the app opens. */
let hasBlinked = false;

/** True for one moment, soon after the app opens. For the logo. */
export function useBlinkOnOpen(enabled: boolean): boolean {
  const reduceMotion = useReducedMotion();
  const [shut, setShut] = useState(false);
  const running = enabled && !reduceMotion;

  useEffect(() => {
    if (!running || hasBlinked) {
      return;
    }
    let timer = setTimeout(() => {
      hasBlinked = true;
      setShut(true);
      timer = setTimeout(() => setShut(false), SHUT_MS);
    }, FIRST_BLINK_MS);
    return () => {
      clearTimeout(timer);
      setShut(false);
    };
  }, [running]);

  return running && shut;
}
