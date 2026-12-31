import { displayTeamName } from '../../lib/teamColors';
import { Modal, Pressable, Text, View } from '../../tw';
import { CodePlate } from '../night/CodePlate';
import { DriverHelmet } from '../night/Helmet';
import { NationalityFlag } from './FlagImage';

/** Who a driver chip stands for. Every field but the code can be missing. */
export type DriverIdentity = {
  code: string;
  displayName?: string | null;
  number?: number | null;
  team?: string | null;
  nationality?: string | null;
};

/** Whether there is anything to say beyond the three letters already on screen. */
export function hasDriverDetail(driver: DriverIdentity): boolean {
  return (
    driver.displayName != null ||
    driver.number != null ||
    driver.team != null ||
    driver.nationality != null
  );
}

/**
 * The driver card, opened by tapping a code plate. It answers "who is BOR",
 * which is the only question a three-letter code raises.
 *
 * Anywhere on the scrim dismisses. There is no button to close and no action
 * inside: a card that can only be read should not make you find its exit.
 */
export function DriverCard({
  driver,
  onDismiss,
}: {
  driver: DriverIdentity | null;
  onDismiss: () => void;
}) {
  return (
    <Modal
      animationType="fade"
      onRequestClose={onDismiss}
      transparent
      visible={driver !== null}
    >
      {/* Tap anywhere closes, but the scrim is not one big button: labelled
          "Close driver card", it was the only thing VoiceOver read, and the
          card itself went unheard. The card is the modal view; the escape
          gesture closes it. */}
      <Pressable
        accessible={false}
        className="flex-1 items-center justify-center px-8"
        onPress={onDismiss}
        /* The scrim is an inline colour, not `bg-black/70`: the slash-opacity
           utility does not resolve against this app's palette, so the class
           painted nothing and the card floated over an undimmed screen. */
        style={{ backgroundColor: 'rgba(0, 0, 0, 0.7)' }}
      >
        {driver ? (
          <View
            accessibilityViewIsModal
            className="flex-row items-center gap-4 rounded-2xl border-4 border-ink bg-panel p-4"
            onAccessibilityEscape={onDismiss}
          >
            <View className="items-center">
              <DriverHelmet
                code={driver.code}
                number={driver.number}
                size={84}
                team={driver.team}
              />
              <CodePlate
                code={driver.code}
                style={{ marginTop: -8 }}
                team={driver.team}
              />
            </View>
            <View className="shrink gap-1.5">
              {driver.displayName ? (
                <Text className="text-foreground text-[21px] leading-[25px] font-black">
                  {driver.displayName}
                </Text>
              ) : null}
              {driver.team ? (
                <Text className="text-muted text-[16px] font-bold">
                  {displayTeamName(driver.team)}
                </Text>
              ) : null}
              {driver.number != null || driver.nationality ? (
                <View className="flex-row items-center gap-2">
                  {driver.nationality ? (
                    <NationalityFlag code={driver.nationality} width={30} />
                  ) : null}
                  {driver.number != null ? (
                    <Text className="text-foreground text-[18px] font-black">
                      {driver.number}
                    </Text>
                  ) : null}
                </View>
              ) : null}
            </View>
          </View>
        ) : null}
      </Pressable>
    </Modal>
  );
}
