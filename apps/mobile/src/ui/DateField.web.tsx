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
  min?: string;
  max?: string;
  placeholder?: string;
  labelAccessory?: ReactNode;
  warn?: string | null;
  error?: string | null;
  required?: boolean;
}

export function DateField({
  label,
  value,
  onChange,
  min = '1950-01-01',
  max,
  labelAccessory,
  warn,
  error,
  required,
}: DateFieldProps) {
  const { simple } = useUi();
  const { palette } = useTheme();
  return (
    <View className="gap-1.5">
      <View className="min-h-5 flex-row items-center justify-between gap-2">
        <Text variant="label" numberOfLines={1} className="min-w-0 shrink">
          {required ? `${label} *` : label}
        </Text>
        {warn ? null : labelAccessory}
      </View>
      {createElement('input', {
        type: 'date',
        'aria-label': label,
        value: value ?? '',
        min,
        max,
        // Typing gets past `max`, which only limits the browser's own calendar
        onChange: (e: { target: { value: string } }) =>
          e.target.value && onChange(max && e.target.value > max ? max : e.target.value),
        style: {
          minWidth: 0,
          minHeight: simple ? 64 : 48,
          borderRadius: 12,
          border: `2px solid ${error ? palette.expiredDot : warn ? palette.expiringDot : 'transparent'}`,
          background: palette.surface2,
          color: palette.ink900,
          padding: '0 10px',
          fontSize: 14,
          fontFamily: 'DMSans_400Regular, system-ui',
        },
      })}
      {error ? (
        <Text variant="caption" tone="expired-700" accessibilityRole="alert">
          {error}
        </Text>
      ) : warn ? (
        <Text variant="caption" weight="500" tone="expiring-700">
          {warn}
        </Text>
      ) : null}
    </View>
  );
}
