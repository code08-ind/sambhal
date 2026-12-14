// Web preview only: the browser's own time input instead of the phone's time picker.
import { createElement } from 'react';
import { View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { Text } from './Text';
import type { TimeFieldProps } from './TimeField';

export function TimeField({ label, value, onChange, look = 'tile' }: TimeFieldProps) {
  const { palette } = useTheme();
  return (
    <View
      className={
        look === 'tile'
          ? 'flex-1 gap-1 rounded-md bg-surface-2 px-4 py-3'
          : 'flex-row items-center justify-between gap-2'
      }
    >
      <Text
        variant={look === 'tile' ? 'label' : 'body'}
        tone={look === 'tile' ? 'ink-600' : 'ink-900'}
      >
        {label}
      </Text>
      {createElement('input', {
        type: 'time',
        'aria-label': label,
        value,
        onChange: (e: { target: { value: string } }) => e.target.value && onChange(e.target.value),
        style: {
          background: 'transparent',
          border: 'none',
          color: palette.ink900,
          fontSize: look === 'tile' ? 17 : 16,
          width: '100%',
          minWidth: 0,
          fontFamily: 'Inter_600SemiBold, system-ui',
        },
      })}
    </View>
  );
}
