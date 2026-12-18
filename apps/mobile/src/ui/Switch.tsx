import { Pressable, View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { Text } from './Text';
import { useUi } from './useUi';

export interface SwitchRowProps {
  label: string;
  hint?: string;
  value: boolean;
  onChange: (value: boolean) => void;
  /** Line under the row (rows in a list) */
  divider?: boolean;
}

/** A row with a label and an on/off switch (Designs/Reminder timing): brand track when on. */
export function SwitchRow({ label, hint, value, onChange, divider }: SwitchRowProps) {
  const { simple } = useUi();
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={{ checked: value }}
      onPress={() => onChange(!value)}
      style={{ minHeight: simple ? 64 : 56 }}
      className={`flex-row items-center gap-4 py-2 ${divider ? 'border-b border-line' : ''}`}
    >
      <View className="flex-1 gap-1">
        <Text variant="body">{label}</Text>
        {hint ? (
          <Text variant="caption" tone="ink-600">
            {hint}
          </Text>
        ) : null}
      </View>
      <SwitchTrack value={value} />
    </Pressable>
  );
}

/** The switch itself, for rows that bring their own label and press handling */
export function SwitchTrack({ value }: { value: boolean }) {
  const { name } = useTheme();
  return (
    <View
      className={`h-8 w-[52px] justify-center rounded-pill px-1 ${value ? 'items-end bg-brand-600' : `items-start bg-surface-2 ${name === 'highContrast' ? 'border border-ink-900' : 'border border-line'}`}`}
    >
      <View className="h-6 w-6 rounded-pill bg-white" style={{ elevation: 1 }} />
    </View>
  );
}
