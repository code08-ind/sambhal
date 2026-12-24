import { type ComponentRef, type ReactNode, type Ref, useState } from 'react';
import { Platform, TextInput, type TextInputProps, View } from 'react-native';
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
  /** Shows a * after the label */
  required?: boolean;
  /** Fixed text inside the field, left of what is typed: "+91" for a mobile number */
  prefix?: string;
}

/** Filled input: label above (never placeholder-only), 48 tall, brand border on focus, red border and message on error (section 5.11) */
export function TextField({
  label,
  error,
  labelAccessory,
  warn,
  prefix,
  required,
  onFocus,
  onBlur,
  ref,
  ...rest
}: TextFieldProps) {
  const { t, language, mode, simple } = useUi();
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
    <View className="gap-1.5">
      <View className="min-h-5 flex-row items-center justify-between gap-2">
        <Text variant="label" numberOfLines={1} className="min-w-0 shrink">
          {required ? `${label} *` : label}
        </Text>
        {warn ? null : labelAccessory}
      </View>
      <View
        className={`flex-row items-center rounded-md bg-surface-2 ${border}`}
        style={{ minHeight: simple ? 64 : 48 }}
      >
        {prefix ? (
          <Text variant="body" weight="600" className="pl-3.5">
            {prefix}
          </Text>
        ) : null}
        <TextInput
          ref={ref}
          // The server takes no more than this for a one-line detail
          maxLength={200}
          {...rest}
          accessibilityLabel={label}
          accessibilityHint={error ?? warn ?? (required ? t('itemForm.requiredA11y') : undefined)}
          placeholderTextColor={palette.ink400}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          className={`min-w-0 flex-1 self-stretch text-ink-900 ${prefix ? 'pl-2 pr-3.5' : 'px-3.5'} ${rest.multiline ? 'py-3' : ''}`}
          // The box around it shows focus; the browser's own ring would draw a second one (web preview)
          style={[
            textStyle('body', language, mode),
            rest.multiline ? { textAlignVertical: 'top' as const } : null,
            Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null,
          ]}
        />
      </View>
      {error ? (
        <Text
          variant="caption"
          tone="expired-700"
          accessibilityLiveRegion="polite"
          accessibilityRole="alert"
        >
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
