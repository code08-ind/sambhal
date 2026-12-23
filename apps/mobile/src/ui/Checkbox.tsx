import { Pressable, View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { Check } from './icons';
import { Text } from './Text';
import { useUi } from './useUi';

/** Round checkbox with a label (Designs/Reminder timing, "Use these for all …") */
export function Checkbox({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  const { simple } = useUi();
  const { palette } = useTheme();
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityLabel={label}
      accessibilityState={{ checked }}
      onPress={() => onChange(!checked)}
      style={{ minHeight: simple ? 56 : 44 }}
      className="flex-row items-center gap-3"
    >
      <View
        className={`h-6 w-6 items-center justify-center rounded-pill border-2 ${checked ? 'border-brand-600 bg-brand-600' : 'border-line-strong'}`}
      >
        {checked ? <Check size={14} color={palette.surface} strokeWidth={3} /> : null}
      </View>
      <Text variant="body" className="flex-1">
        {label}
      </Text>
    </Pressable>
  );
}
