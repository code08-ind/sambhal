import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { Text, type Tone } from './Text';
import { useUi } from './useUi';

export type ButtonVariant =
  'primary' | 'secondary' | 'tonal' | 'ghost' | 'destructive' | 'danger' | 'quiet' | 'remove';
export type ButtonSize = 'L' | 'M' | 'S';

// 06_DESIGN_DOC.md section 5.3
const fill: Record<ButtonVariant, string> = {
  primary: 'bg-primary',
  secondary: 'bg-surface border border-line',
  tonal: 'bg-brand-50',
  ghost: '',
  destructive: 'bg-expired-50',
  remove: 'bg-expired-700', // the answer to "are you sure?"
  quiet: '', // beside the main button, for what is seldom wanted
  danger: '', // the red words alone, where a filled button would shout
};
const textTone: Record<ButtonVariant, Tone> = {
  primary: 'on-primary',
  secondary: 'ink-900',
  tonal: 'brand-700',
  ghost: 'brand-600',
  destructive: 'expired-700',
  danger: 'expired-700',
  quiet: 'ink-600',
  remove: 'on-primary',
};
const height: Record<ButtonSize, number> = { L: 48, M: 44, S: 36 };

export interface ButtonProps {
  label: string;
  onPress?: () => void;
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: ReactNode;
  loading?: boolean;
  disabled?: boolean;
  /** Stretch to the full width (screen footers) */
  block?: boolean;
  accessibilityHint?: string;
}

export function Button({
  label,
  onPress,
  variant = 'primary',
  size = 'L',
  icon,
  loading,
  disabled,
  block,
  accessibilityHint,
}: ButtonProps) {
  const { simple } = useUi();
  const { palette } = useTheme();
  // Simple Mode: touch targets of at least 56 (section 3.4)
  const minHeight = Math.max(height[size], simple ? 56 : 0);
  const inactive = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: !!disabled, busy: !!loading }}
      disabled={inactive}
      hitSlop={size === 'S' ? 6 : undefined}
      onPress={onPress}
      style={{ minHeight }}
      className={`flex-row items-center justify-center gap-2 rounded-pill px-4 py-2 ${fill[variant]} ${block ? 'self-stretch' : 'self-start'} ${disabled ? 'opacity-40' : ''} active:scale-[0.97] active:opacity-90`}
    >
      {loading ? (
        <ActivityIndicator
          color={variant === 'primary' || variant === 'remove' ? palette.onPrimary : palette.ink900}
        />
      ) : (
        <>
          {icon ? <View importantForAccessibility="no">{icon}</View> : null}
          <Text
            variant={size === 'S' ? 'label' : 'bodyL'}
            weight="600"
            tone={textTone[variant]}
            className="text-center"
          >
            {label}
          </Text>
        </>
      )}
    </Pressable>
  );
}
