import { createContext, useContext } from 'react';

/** `PickEditorModal`'s title bar and the padding under it. */
export const EDITOR_CHROME_HEIGHT = 64;

/**
 * Lets a picker inside `PickEditorModal` bring the top of the editor back into
 * view when it moves to another step. Does nothing outside one.
 */
export const EditorScrollToTop = createContext<() => void>(() => {});

export function useEditorScrollToTop() {
  return useContext(EditorScrollToTop);
}
