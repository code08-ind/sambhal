// Time of day field ("9:00 am"): opens the phone's own time picker.
import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { formatTime } from '@sambhal/shared';
import { useState } from 'react';
import { Platform, Pressable, View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { BottomSheet } from './BottomSheet';
import { Button } from './Button';
import { ChevronDown } from './icons';
import { Text } from './Text';
import { useUi } from './useUi';

const toDate = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number) as [number, number];
  const d = new Date();
  d.setHours(h, m, 0, 0);
  return d;
};
const toHhmm = (d: Date) =>
  `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

export interface TimeFieldProps {
  label: string;
  /** 'HH:MM' */
  value: string;
  onChange: (hhmm: string) => void;
  /** 'tile': small label above a big time with ▾ (Settings - Reminders quiet hours); 'row': inline */
  look?: 'tile' | 'row';
}

export function TimeField({ label, value, onChange, look = 'tile' }: TimeFieldProps) {
  const { t, language, simple } = useUi();
  const { palette } = useTheme();
  const [iosOpen, setIosOpen] = useState(false);
  const [draft, setDraft] = useState(value);
  const open = () => {
    if (Platform.OS === 'android') {
      DateTimePickerAndroid.open({
        value: toDate(value),
        mode: 'time',
        onValueChange: (_e, d) => onChange(toHhmm(d)),
      });
    } else {
      setDraft(value);
      setIosOpen(true);
    }
  };
  const shown = formatTime(value, language);
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}, ${shown}`}
        onPress={open}
        style={{ minHeight: simple ? 64 : 48 }}
        className={
          look === 'tile'
            ? 'flex-1 flex-row items-center justify-between gap-2 rounded-md bg-surface-2 px-3.5 py-2'
            : 'flex-row items-center justify-between gap-2'
        }
      >
        {look === 'tile' ? (
          <>
            <View className="gap-0.5">
              <Text variant="label" tone="ink-600">
                {label}
              </Text>
              <Text variant="headline" tabular>
                {shown}
              </Text>
            </View>
            <ChevronDown size={20} color={palette.ink600} />
          </>
        ) : (
          <>
            <Text variant="body">{label}</Text>
            <Text variant="body" tone="ink-600" tabular>
              {`${shown} ›`}
            </Text>
          </>
        )}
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
            mode="time"
            display="spinner"
            onValueChange={(_e, d) => setDraft(toHhmm(d))}
          />
        </BottomSheet>
      ) : null}
    </>
  );
}
