import { createContext, useContext } from 'react';

/**
 * Lets a picker inside `PickEditorModal` bring the top of the editor back into
 * view, where the finished Top 5 and its button are. Does nothing outside one.
 */
export const EditorScrollToTop = createContext<() => void>(() => {});

export function useEditorScrollToTop() {
  return useContext(EditorScrollToTop);
}
