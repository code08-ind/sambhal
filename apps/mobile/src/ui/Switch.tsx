import { Pressable, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, withTiming } from 'react-native-reanimated';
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
      style={{ minHeight: simple ? 64 : 48 }}
      className={`flex-row items-center gap-4 py-2 ${divider ? 'border-b border-line' : ''}`}
    >
      <View className="flex-1 gap-0.5">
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
  const still = useReducedMotion();
  // The thumb slides across
  const at = useAnimatedStyle(() => ({
    transform: [{ translateX: withTiming(value ? 18 : 0, { duration: still ? 0 : 160 }) }],
  }));
  return (
    <View
      className={`h-7 w-[46px] justify-center rounded-pill px-1 ${value ? 'bg-brand-600' : `${name === 'highContrast' ? 'border border-ink-900 bg-surface-2' : 'bg-line-strong'}`}`}
    >
      <Animated.View
        style={[
          { width: 20, height: 20, borderRadius: 10, backgroundColor: '#FFFFFF', elevation: 1 },
          at,
        ]}
      />
    </View>
  );
}
