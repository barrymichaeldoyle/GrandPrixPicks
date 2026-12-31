import { useRef, useState } from 'react';
import type { ComponentProps } from 'react';
import { Alert } from 'react-native';

import { seasonPicksEdited, type SeasonPicksEdit } from '../../lib/seasonPicks';
import { podiumDrivers } from '../../screens/picks/picksShared';
import { PickEditorModal, PicksDone } from '../../screens/picks/PicksStates';
import type { PodiumDriver } from '../night/Podium';
import { SeasonPicksEditor, type SeasonPicksStep } from './SeasonPicksEditor';

/**
 * `SeasonPicksEditor` in its full-screen modal, for season picks and default
 * picks. Close and Android's back button both ask before dropping
 * unsaved picks: nothing is saved until the last step, so each of them used to
 * throw the whole set away.
 *
 * With `onEdit` the caller keeps every edit itself (a guest's draft on the
 * device), so there is nothing to lose and closing does not ask.
 */
export function SeasonPicksEditorModal({
  title,
  subtitle,
  top5Title,
  celebrate = false,
  onClose,
  onEdit,
  onSave,
  ...editor
}: Omit<
  ComponentProps<typeof SeasonPicksEditor>,
  'onDraggingChange' | 'onEdit' | 'step' | 'onStepChange'
> & {
  /** What is being picked, under the step's own title. */
  title: string;
  subtitle?: string;
  /** The Top 5 step's title. */
  top5Title: string;
  /** End on "You're in!" after the save. Without it the caller closes. */
  celebrate?: boolean;
  onClose: () => void;
  onEdit?: (edit: SeasonPicksEdit) => void;
}) {
  const [dragging, setDragging] = useState(false);
  const [step, setStep] = useState<SeasonPicksStep>('top5');
  const [saved, setSaved] = useState<PodiumDriver[] | null>(null);
  const initial = {
    topFive: editor.initialTopFive,
    selections: editor.initialSelections,
  };
  const opened = useRef<SeasonPicksEdit>(initial);
  const current = useRef<SeasonPicksEdit>(initial);

  function close() {
    // Back goes back a step before it leaves.
    if (step === 'teammates' && saved === null) {
      setStep('top5');
      return;
    }
    if (
      saved !== null ||
      onEdit ||
      !seasonPicksEdited(opened.current, current.current)
    ) {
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
      celebrate={saved !== null}
      onClose={close}
      scrollEnabled={!dragging}
      {...(saved === null
        ? {
            title: step === 'top5' ? top5Title : 'Who wins?',
            subtitle: subtitle ? `${title} · ${subtitle}` : title,
          }
        : {})}
    >
      {saved === null ? (
        <SeasonPicksEditor
          {...editor}
          onDraggingChange={setDragging}
          onEdit={(edit) => {
            current.current = edit;
            onEdit?.(edit);
          }}
          onSave={async (topFive, choices) => {
            await onSave(topFive, choices);
            if (celebrate) {
              setSaved(podiumDrivers(topFive, editor.grid.drivers));
            }
          }}
          onStepChange={setStep}
          step={step}
        />
      ) : (
        <PicksDone drivers={saved} onDone={onClose} />
      )}
    </PickEditorModal>
  );
}
