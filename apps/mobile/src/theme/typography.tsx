// Per-weight subpaths, not the package root. Importing named exports from the
// root drags every weight and italic into the bundle: Metro does not
// tree-shake these packages, and the root index `require`s all 14 files. Load
// just the faces in use.
import { Rubik_400Regular } from '@expo-google-fonts/rubik/400Regular';
import { Rubik_500Medium } from '@expo-google-fonts/rubik/500Medium';
import { Rubik_700Bold } from '@expo-google-fonts/rubik/700Bold';
import { Rubik_900Black } from '@expo-google-fonts/rubik/900Black';
import { useFonts } from 'expo-font';
import type { ReactNode } from 'react';
import { createContext, useContext } from 'react';

import { RUBIK } from './rubik';

/**
 * One typeface, Rubik, for everything (`docs/night-grid.md`, rule 8).
 *
 * `Text` and `TextInput` in `src/tw` already turn a weight class into the
 * right face, so a screen writes `font-black` and never needs these. They are
 * for what cannot go through the wrapper: SVG text and navigation titles.
 */
type TypographyContextValue = {
  /** False until the faces are registered, and for good if they fail. */
  fontsLoaded: boolean;
  /** Titles. */
  titleFontFamily?: string;
  headlineFontFamily?: string;
  /**
   * Figures in dense rows. Bold rather than black: those columns were sized
   * for a monospace face, and black digits are wider than it was.
   */
  numeralFontFamily?: string;
  /** Figures at hero size: countdowns, big scores. */
  displayFontFamily?: string;
};

const NOT_LOADED: TypographyContextValue = { fontsLoaded: false };

const LOADED: TypographyContextValue = {
  fontsLoaded: true,
  headlineFontFamily: RUBIK.black,
  titleFontFamily: RUBIK.black,
  numeralFontFamily: RUBIK.bold,
  displayFontFamily: RUBIK.black,
};

const TypographyContext = createContext<TypographyContextValue>(NOT_LOADED);

export function TypographyProvider({ children }: { children: ReactNode }) {
  const [fontsLoaded] = useFonts({
    Rubik_400Regular,
    Rubik_500Medium,
    Rubik_700Bold,
    Rubik_900Black,
  });

  return (
    <TypographyContext.Provider value={fontsLoaded ? LOADED : NOT_LOADED}>
      {children}
    </TypographyContext.Provider>
  );
}

export function useTypography() {
  return useContext(TypographyContext);
}
