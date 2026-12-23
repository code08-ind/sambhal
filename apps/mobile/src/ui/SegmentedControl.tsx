import { Pressable, View } from 'react-native';
import { Text } from './Text';
import { useUi } from './useUi';

export interface SegmentedControlProps<T extends string> {
  label: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  /** 'fill': one full-width bar with equal segments (Items status bar); default: wrapping pills */
  layout?: 'pills' | 'fill';
}

/** Pills in a row; the selected one is ink with white text (section 5.4). Wraps for long Hindi labels. */
export function SegmentedControl<T extends string>({
  label,
  options,
  value,
  onChange,
  layout = 'pills',
}: SegmentedControlProps<T>) {
  const { simple } = useUi();
  const fill = layout === 'fill';
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      className={fill ? 'flex-row gap-1 rounded-pill bg-surface p-1' : 'flex-row flex-wrap gap-2'}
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
            hitSlop={{ top: 4, bottom: 4 }}
            style={{ minHeight: simple ? 56 : 36 }}
            className={`items-center justify-center rounded-pill ${fill ? 'flex-1 px-1' : 'px-4'} ${selected ? 'bg-primary' : fill ? '' : 'bg-surface'}`}
          >
            <Text
              variant="label"
              weight={fill ? '600' : undefined}
              tone={selected ? 'on-primary' : fill ? 'ink-600' : 'ink-900'}
              numberOfLines={1}
              adjustsFontSizeToFit={fill}
            >
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
