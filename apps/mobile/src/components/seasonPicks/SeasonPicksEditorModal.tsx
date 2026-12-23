import { useRef, useState } from 'react';
import type { ComponentProps } from 'react';
import { Alert } from 'react-native';

import { seasonPicksEdited, type SeasonPicksEdit } from '../../lib/seasonPicks';
import { PickEditorModal } from '../../screens/picks/PicksStates';
import { SeasonPicksEditor } from './SeasonPicksEditor';

/**
 * `SeasonPicksEditor` in its full-screen modal, for season picks and default
 * picks. Close, Cancel and Android's back button all ask before dropping
 * unsaved picks: nothing is saved until the last step, so each of them used to
 * throw the whole set away.
 *
 * With `onEdit` the caller keeps every edit itself (a guest's draft on the
 * device), so there is nothing to lose and closing does not ask.
 */
export function SeasonPicksEditorModal({
  title,
  subtitle,
  onClose,
  onEdit,
  ...editor
}: Omit<
  ComponentProps<typeof SeasonPicksEditor>,
  'onCancel' | 'onDraggingChange' | 'onEdit'
> & {
  title: string;
  subtitle?: string;
  onClose: () => void;
  onEdit?: (edit: SeasonPicksEdit) => void;
}) {
  const [dragging, setDragging] = useState(false);
  const initial = {
    topFive: editor.initialTopFive,
    selections: editor.initialSelections,
  };
  const opened = useRef<SeasonPicksEdit>(initial);
  const current = useRef<SeasonPicksEdit>(initial);

  function close() {
    if (onEdit || !seasonPicksEdited(opened.current, current.current)) {
      onClose();
      return;
    }
    Alert.alert('Discard your changes?', undefined, [
      { text: 'Keep editing', style: 'cancel' },
      { text: 'Discard', style: 'destructive', onPress: onClose },
    ]);
  }

  return (
    <PickEditorModal
      onClose={close}
      scrollEnabled={!dragging}
      subtitle={subtitle}
      title={title}
    >
      <SeasonPicksEditor
        {...editor}
        onCancel={close}
        onDraggingChange={setDragging}
        onEdit={(edit) => {
          current.current = edit;
          onEdit?.(edit);
        }}
      />
    </PickEditorModal>
  );
}
