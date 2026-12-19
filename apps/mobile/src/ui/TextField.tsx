import { type ComponentRef, type ReactNode, type Ref, useState } from 'react';
import { TextInput, type TextInputProps, View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { Text } from './Text';
import { textStyle } from './typography';
import { useUi } from './useUi';

export interface TextFieldProps extends Omit<TextInputProps, 'style' | 'ref'> {
  label: string;
  ref?: Ref<ComponentRef<typeof TextInput>>;
  /** Shown under the field, announced to screen readers (06_DESIGN_DOC.md section 7) */
  error?: string | null;
  /** Right of the label: e.g. a sparkle for a value read from the bill */
  labelAccessory?: ReactNode;
  /** Amber "Please check" state for a value read with low confidence (not an error) */
  warn?: string | null;
}

/** Filled input: label above (never placeholder-only), 56 tall, brand border on focus, red border and message on error (section 5.11) */
export function TextField({
  label,
  error,
  labelAccessory,
  warn,
  onFocus,
  onBlur,
  ref,
  ...rest
}: TextFieldProps) {
  const { language, mode, simple } = useUi();
  const { palette } = useTheme();
  const [focused, setFocused] = useState(false);
  const border = error
    ? 'border-2 border-expired-dot'
    : focused
      ? 'border-2 border-brand-600'
      : warn
        ? 'border-2 border-expiring-dot'
        : 'border-2 border-transparent';

  return (
    <View className="gap-2">
      <View className="flex-row items-center justify-between gap-2">
        <Text variant="label">{label}</Text>
        {warn && !error ? (
          <Text variant="label" weight="600" tone="expiring-700">
            {warn}
          </Text>
        ) : (
          labelAccessory
        )}
      </View>
      <TextInput
        ref={ref}
        // The server takes no more than this for a one-line detail
        maxLength={200}
        {...rest}
        accessibilityLabel={label}
        accessibilityHint={error ?? warn ?? undefined}
        placeholderTextColor={palette.ink400}
        onFocus={(e) => {
          setFocused(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          onBlur?.(e);
        }}
        className={`rounded-md bg-surface-2 px-4 text-ink-900 ${border}`}
        style={[textStyle('body', language, mode), { minHeight: simple ? 64 : 56 }]}
      />
      {error ? (
        <Text
          variant="caption"
          tone="expired-700"
          accessibilityLiveRegion="polite"
          accessibilityRole="alert"
        >
          {error}
        </Text>
      ) : null}
    </View>
  );
}
