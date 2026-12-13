import { Pressable, View } from 'react-native';
import { Text } from './Text';
import { useUi } from './useUi';

export interface SegmentedControlProps<T extends string> {
  label: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}

/** Pills in a row; the selected one is ink with white text (section 5.4). Wraps for long Hindi labels. */
export function SegmentedControl<T extends string>({
  label,
  options,
  value,
  onChange,
}: SegmentedControlProps<T>) {
  const { simple } = useUi();
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      className="flex-row flex-wrap gap-2"
    >
      {options.map((o) => {
        const selected = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="radio"
            accessibilityLabel={o.label}
            accessibilityState={{ checked: selected }}
            onPress={() => onChange(o.value)}
            style={{ minHeight: simple ? 56 : 44 }}
            className={`items-center justify-center rounded-pill px-4 ${selected ? 'bg-primary' : 'bg-surface'}`}
          >
            <Text variant="label" tone={selected ? 'on-primary' : 'ink-900'}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
