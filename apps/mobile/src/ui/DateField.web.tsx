// Web preview only: the browser's own date input instead of the phone's date picker.
import { createElement, type ReactNode } from 'react';
import { View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { Text } from './Text';
import { useUi } from './useUi';

export interface DateFieldProps {
  label: string;
  value: string | null;
  onChange: (date: string) => void;
  max?: string;
  placeholder?: string;
  labelAccessory?: ReactNode;
  warn?: string | null;
}

export function DateField({ label, value, onChange, max, labelAccessory, warn }: DateFieldProps) {
  const { simple } = useUi();
  const { palette } = useTheme();
  return (
    <View className="gap-2">
      <View className="flex-row items-center justify-between gap-2">
        <Text variant="label">{label}</Text>
        {warn ? (
          <Text variant="label" weight="600" tone="expiring-700">
            {warn}
          </Text>
        ) : (
          labelAccessory
        )}
      </View>
      {createElement('input', {
        type: 'date',
        'aria-label': label,
        value: value ?? '',
        max,
        onChange: (e: { target: { value: string } }) => e.target.value && onChange(e.target.value),
        style: {
          minHeight: simple ? 64 : 56,
          borderRadius: 16,
          border: `2px solid ${warn ? palette.expiringDot : 'transparent'}`,
          background: palette.surface2,
          color: palette.ink900,
          padding: '0 16px',
          fontSize: 16,
          fontFamily: 'Inter_400Regular, system-ui',
        },
      })}
    </View>
  );
}
