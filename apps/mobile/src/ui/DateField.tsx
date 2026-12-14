// Date field: shows the date as the designs write it ("28 Nov 2026" / "28 नवं 2026") and opens the
// phone's own date picker (Android dialog; iOS inline calendar in a sheet).
import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { formatDate, localToday } from '@sambhal/shared';
import { useState } from 'react';
import { Platform, Pressable, View } from 'react-native';
import { BottomSheet } from './BottomSheet';
import { Button } from './Button';
import { Text } from './Text';
import { useUi } from './useUi';

/** 'YYYY-MM-DD' -> local Date at noon (noon keeps time-zone shifts from changing the day) */
const toDate = (d: string) => new Date(`${d}T12:00:00`);

export interface DateFieldProps {
  label: string;
  /** 'YYYY-MM-DD' or null when not set */
  value: string | null;
  onChange: (date: string) => void;
  /** Latest pickable day, 'YYYY-MM-DD' (e.g. today for a purchase date) */
  max?: string;
  placeholder?: string;
}

export function DateField({ label, value, onChange, max, placeholder }: DateFieldProps) {
  const { t, language, simple } = useUi();
  const [iosOpen, setIosOpen] = useState(false);
  const [draft, setDraft] = useState(value ?? localToday());

  const open = () => {
    const current = toDate(value ?? (max && max < localToday() ? max : localToday()));
    if (Platform.OS === 'android') {
      DateTimePickerAndroid.open({
        value: current,
        mode: 'date',
        maximumDate: max ? toDate(max) : undefined,
        onValueChange: (_e, date) => onChange(localToday(date)),
      });
    } else {
      setDraft(localToday(current));
      setIosOpen(true);
    }
  };

  const shown = value ? formatDate(value, language) : (placeholder ?? '');
  return (
    <View className="gap-2">
      <Text variant="label">{label}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}, ${shown}`}
        onPress={open}
        style={{ minHeight: simple ? 64 : 56 }}
        className="justify-center rounded-md bg-surface-2 px-4 active:opacity-80"
      >
        <Text variant="body" tone={value ? 'ink-900' : 'ink-600'} tabular>
          {shown}
        </Text>
      </Pressable>
      {Platform.OS === 'ios' ? (
        <BottomSheet
          visible={iosOpen}
          onClose={() => setIosOpen(false)}
          title={label}
          footer={
            <Button
              label={t('common.done')}
              block
              onPress={() => {
                onChange(draft);
                setIosOpen(false);
              }}
            />
          }
        >
          <DateTimePicker
            value={toDate(draft)}
            mode="date"
            display="inline"
            maximumDate={max ? toDate(max) : undefined}
            onValueChange={(_e, date) => setDraft(localToday(date))}
          />
        </BottomSheet>
      ) : null}
    </View>
  );
}
