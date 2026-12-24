// Date field: shows the date as the designs write it ("28 Nov 2026" / "28 नवं 2026") and opens the
// phone's own date picker (Android dialog; iOS inline calendar in a sheet).
import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { formatDate, localToday } from '@sambhal/shared';
import { type ReactNode, useState } from 'react';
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
  /** Earliest pickable day; 1950 unless given, so the wheel can't be left on 1800 */
  min?: string;
  /** Latest pickable day, 'YYYY-MM-DD' (e.g. today for a purchase date) */
  max?: string;
  placeholder?: string;
  labelAccessory?: ReactNode;
  /** Amber "Please check" state (see TextField) */
  warn?: string | null;
  /** Shown under the field, in red */
  error?: string | null;
  /** Shows a * after the label */
  required?: boolean;
}

export function DateField({
  label,
  value,
  onChange,
  min = '1950-01-01',
  max,
  placeholder,
  labelAccessory,
  warn,
  error,
  required,
}: DateFieldProps) {
  const { t, language, simple } = useUi();
  const [iosOpen, setIosOpen] = useState(false);
  const [draft, setDraft] = useState(value ?? localToday());

  const open = () => {
    const current = toDate(value ?? (max && max < localToday() ? max : localToday()));
    if (Platform.OS === 'android') {
      DateTimePickerAndroid.open({
        value: current,
        mode: 'date',
        minimumDate: toDate(value && value < min ? value : min),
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
    <View className="gap-1.5">
      <View className="min-h-5 flex-row items-center justify-between gap-2">
        <Text variant="label" numberOfLines={1} className="min-w-0 shrink">
          {required ? `${label} *` : label}
        </Text>
        {warn ? null : labelAccessory}
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}, ${shown}`}
        accessibilityHint={error ?? warn ?? (required ? t('itemForm.requiredA11y') : undefined)}
        onPress={open}
        style={{ minHeight: simple ? 64 : 48 }}
        className={`justify-center rounded-md border-2 bg-surface-2 px-3.5 active:opacity-80 ${error ? 'border-expired-dot' : warn ? 'border-expiring-dot' : 'border-transparent'}`}
      >
        <Text variant="body" tone={value ? 'ink-900' : 'ink-600'} tabular>
          {shown}
        </Text>
      </Pressable>
      {error ? (
        <Text
          variant="caption"
          tone="expired-700"
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
        >
          {error}
        </Text>
      ) : warn ? (
        <Text variant="caption" weight="500" tone="expiring-700">
          {warn}
        </Text>
      ) : null}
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
