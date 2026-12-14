import { Pressable, View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { Minus, Plus } from './icons';
import { Text } from './Text';
import { useUi } from './useUi';

/** − 1 + (Designs/Add renewal, Repeats): a whole number between min and max */
export function Stepper({
  label,
  value,
  onChange,
  min = 1,
  max = 120,
  decreaseLabel,
  increaseLabel,
}: {
  label: string;
  value: number;
  onChange: (n: number) => void;
  min?: number;
  max?: number;
  decreaseLabel: string;
  increaseLabel: string;
}) {
  const { simple } = useUi();
  const { palette } = useTheme();
  const size = simple ? 52 : 44;
  const button = (dir: -1 | 1) => {
    const disabled = dir < 0 ? value <= min : value >= max;
    const Icon = dir < 0 ? Minus : Plus;
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={dir < 0 ? decreaseLabel : increaseLabel}
        accessibilityState={{ disabled }}
        disabled={disabled}
        onPress={() => onChange(value + dir)}
        style={{ width: size, height: size, opacity: disabled ? 0.4 : 1 }}
        className="items-center justify-center rounded-pill bg-surface"
      >
        <Icon size={20} color={palette.ink900} strokeWidth={1.75} />
      </Pressable>
    );
  };
  return (
    <View
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ min, max, now: value }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => {
        if (e.nativeEvent.actionName === 'increment' && value < max) onChange(value + 1);
        if (e.nativeEvent.actionName === 'decrement' && value > min) onChange(value - 1);
      }}
      className="flex-row items-center gap-2 self-start rounded-pill bg-surface-2 p-1"
    >
      {button(-1)}
      <Text variant="headline" tabular className="min-w-8 text-center">
        {String(value)}
      </Text>
      {button(1)}
    </View>
  );
}
