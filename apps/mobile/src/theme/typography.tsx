// Per-weight subpaths, not the package root. Importing named exports from the
// root drags every weight and italic into the bundle — Metro does not
// tree-shake these packages, and the root index `require`s all 18 Archivo and
// 14 IBM Plex Mono files. That took the export from 19 bundled font files to
// 51. Load just the faces in use.
import { Archivo_900Black_Italic } from '@expo-google-fonts/archivo/900Black_Italic';
import { Archivo_300Light } from '@expo-google-fonts/archivo/300Light';
import { Archivo_400Regular } from '@expo-google-fonts/archivo/400Regular';
import { Archivo_600SemiBold } from '@expo-google-fonts/archivo/600SemiBold';
import { IBMPlexMono_400Regular } from '@expo-google-fonts/ibm-plex-mono/400Regular';
import { IBMPlexMono_600SemiBold } from '@expo-google-fonts/ibm-plex-mono/600SemiBold';
import { useFonts } from 'expo-font';
import type { ReactNode } from 'react';
import { createContext, useContext } from 'react';

/**
 * Archivo for text, IBM Plex Mono for every figure, matching
 * `packages/shared/src/tokens.ts` and the web app.
 *
 * Archivo Black Italic is reserved for race and screen headings.
 */
type TypographyContextValue = {
  /** Wordmark / hero titles. */
  titleFontFamily?: string;
  broadcastFontFamily?: string;
  /** Figures at body size: positions, scores, times. */
  numeralFontFamily?: string;
  /** Figures at hero size: countdowns, big scores. */
  displayFontFamily?: string;
};

const TypographyContext = createContext<TypographyContextValue>({});

export function TypographyProvider({ children }: { children: ReactNode }) {
  const [fontsLoaded] = useFonts({
    Archivo_900Black_Italic,
    Archivo_300Light,
    Archivo_400Regular,
    Archivo_600SemiBold,
    IBMPlexMono_400Regular,
    IBMPlexMono_600SemiBold,
  });
  const value: TypographyContextValue = {
    broadcastFontFamily: fontsLoaded ? 'Archivo_900Black_Italic' : undefined,
    titleFontFamily: fontsLoaded ? 'Archivo_600SemiBold' : undefined,
    numeralFontFamily: fontsLoaded ? 'IBMPlexMono_400Regular' : undefined,
    // The hero countdown is the one figure that carries weight as well as size;
    // semibold is the top of the loaded range.
    displayFontFamily: fontsLoaded ? 'IBMPlexMono_600SemiBold' : undefined,
  };

  return (
    <TypographyContext.Provider value={value}>
      {children}
    </TypographyContext.Provider>
  );
}

export function useTypography() {
  return useContext(TypographyContext);
}
