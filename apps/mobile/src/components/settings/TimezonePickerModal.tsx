import { Ionicons } from '../ui/Ionicons';
import { SheetSafeArea } from '../ui/SheetSafeArea';
import { getDeviceTimeZone } from '@grandprixpicks/shared/dates';
import { useState } from 'react';

import { timezoneOffsetLabel } from '../../lib/timezoneOffset';
import { colors } from '../../theme/tokens';
import { FlatList, Modal, Pressable, Text, TextInput, View } from '../../tw';

import { nightInput, nightRow } from '../night/classes';
import { NightButton } from '../night/NightButton';
import { NightTitle } from '../ui/Night';

const COMMON_TIMEZONES = [
  'UTC',
  'Europe/London',
  'Europe/Paris',
  'Europe/Berlin',
  'Europe/Amsterdam',
  'Europe/Madrid',
  'Europe/Rome',
  'Europe/Stockholm',
  'Europe/Vienna',
  'Europe/Warsaw',
  'Europe/Istanbul',
  'Europe/Moscow',
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'America/Toronto',
  'America/Vancouver',
  'America/Mexico_City',
  'America/Sao_Paulo',
  'America/Buenos_Aires',
  'Asia/Dubai',
  'Asia/Kolkata',
  'Asia/Singapore',
  'Asia/Hong_Kong',
  'Asia/Shanghai',
  'Asia/Tokyo',
  'Asia/Seoul',
  'Australia/Sydney',
  'Australia/Melbourne',
  'Australia/Perth',
  'Pacific/Auckland',
  'Africa/Johannesburg',
  'Africa/Cairo',
];

type TimezonePickerModalProps = {
  visible: boolean;
  currentValue?: string;
  onClose: () => void;
  onSelect: (timezone: string | null) => void;
};

export function TimezonePickerModal({
  visible,
  currentValue,
  onClose,
  onSelect,
}: TimezonePickerModalProps) {
  const [filter, setFilter] = useState('');

  const q = filter.trim().toLowerCase();
  const filtered = !q
    ? COMMON_TIMEZONES
    : COMMON_TIMEZONES.filter(
        (tz) =>
          tz.toLowerCase().includes(q) ||
          timezoneOffsetLabel(tz).toLowerCase().includes(q),
      );

  return (
    <Modal
      animationType="slide"
      onRequestClose={onClose}
      presentationStyle="formSheet"
      visible={visible}
    >
      <SheetSafeArea>
        <View className="flex-1 bg-page px-4 pt-4">
          <View className="flex-row items-center justify-between pb-3">
            <View className="min-w-0 flex-1">
              <NightTitle compact>Time zone</NightTitle>
            </View>
            <NightButton
              accessibilityLabel="Close"
              icon="close"
              onPress={onClose}
              size="sm"
              tone="dark"
            />
          </View>

          <TextInput
            autoCapitalize="none"
            autoCorrect={false}
            onChangeText={setFilter}
            placeholder="Search"
            placeholderTextColor={colors.textMuted}
            className={`mb-3 ${nightInput}`}
            value={filter}
          />

          <Pressable
            accessibilityRole="button"
            className={`mb-3 ${nightRow}`}
            onPress={() => {
              onSelect(null);
              onClose();
            }}
          >
            <Ionicons color={colors.text} name="phone-portrait" size={20} />
            <View className="flex-1 gap-0.5">
              <Text className="text-foreground text-[17px] leading-[21px] font-bold">
                Same as this device
              </Text>
              <Text className="text-muted text-[14px] leading-[18px] font-bold">
                {getDeviceTimeZone() ?? 'UTC'}
              </Text>
            </View>
            {!currentValue ? (
              <Ionicons color={colors.accent} name="checkmark" size={24} />
            ) : null}
          </Pressable>

          <FlatList
            data={filtered}
            keyExtractor={(tz) => tz}
            // The list is searched with the keyboard up: a tap picks the row
            // rather than only dismissing the keyboard, a drag puts it away, and
            // the last results scroll clear of it.
            automaticallyAdjustKeyboardInsets
            keyboardDismissMode="on-drag"
            keyboardShouldPersistTaps="handled"
            renderItem={({ item }) => {
              const isSelected = item === currentValue;
              return (
                <Pressable
                  accessibilityRole="button"
                  className={`min-h-[56px] flex-row items-center gap-3 border-b-[3px] border-ink px-1.5 py-2 ${
                    isSelected ? 'bg-panel' : ''
                  }`}
                  onPress={() => {
                    onSelect(item);
                    onClose();
                  }}
                >
                  <View className="flex-1 gap-0.5">
                    <Text className="text-foreground text-[17px] leading-[21px] font-bold">
                      {item.replace(/_/g, ' ')}
                    </Text>
                    <Text className="text-muted text-[14px] leading-[18px] font-bold">
                      {timezoneOffsetLabel(item)}
                    </Text>
                  </View>
                  {isSelected ? (
                    <Ionicons
                      color={colors.accent}
                      name="checkmark"
                      size={24}
                    />
                  ) : null}
                </Pressable>
              );
            }}
            showsVerticalScrollIndicator={false}
          />
        </View>
      </SheetSafeArea>
    </Modal>
  );
}
