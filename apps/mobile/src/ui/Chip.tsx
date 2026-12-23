import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { Check, ChevronDown } from './icons';
import { useOnCard } from './onCard';
import { Text } from './Text';
import { useUi } from './useUi';

export interface ChipProps {
  label: string;
  selected: boolean;
  onPress: () => void;
  /** 'radio' when only one in the group can be on (e.g. warranty length), else 'checkbox' */
  role?: 'radio' | 'checkbox';
}

/** Choice chip (section 5.4): grey when off; ink when on, with a check when several can be. Wraps in rows. */
export function Chip({ label, selected, onPress, role = 'checkbox' }: ChipProps) {
  const { simple } = useUi();
  const { palette } = useTheme();
  const off = useOnCard() ? 'bg-surface-2' : 'bg-surface';
  return (
    <Pressable
      accessibilityRole={role}
      accessibilityLabel={label}
      accessibilityState={{ checked: selected }}
      onPress={onPress}
      hitSlop={4}
      style={{ minHeight: simple ? 56 : 36 }}
      className={`max-w-full flex-row items-center justify-center gap-1.5 rounded-pill px-3.5 ${selected ? 'bg-primary' : off} active:opacity-80`}
    >
      {selected && role === 'checkbox' ? (
        <Check size={14} color={palette.onPrimary} strokeWidth={2.5} />
      ) : null}
      <Text
        variant="label"
        weight="600"
        numberOfLines={2}
        className="min-w-0 shrink"
        tone={selected ? 'on-primary' : 'ink-900'}
      >
        {label}
      </Text>
    </Pressable>
  );
}

/** Pill that opens a choice, e.g. "Category ▾" above a list; shows how many are picked */
export function DropdownChip({
  label,
  count = 0,
  onPress,
}: {
  label: string;
  count?: number;
  onPress: () => void;
}) {
  const { palette } = useTheme();
  const on = count > 0;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={on ? `${label}, ${count}` : label}
      onPress={onPress}
      hitSlop={4}
      className={`min-h-9 flex-row items-center gap-1.5 rounded-pill px-3.5 ${on ? 'bg-primary' : 'bg-surface'} active:opacity-80`}
    >
      <Text variant="label" weight="600" tone={on ? 'on-primary' : 'ink-900'}>
        {on ? `${label} · ${count}` : label}
      </Text>
      <ChevronDown size={16} color={on ? palette.onPrimary : palette.ink900} />
    </Pressable>
  );
}

/** Chips that wrap onto more lines (Hindi labels are longer) */
export function ChipRow({ children, label }: { children: ReactNode; label?: string }) {
  return (
    <View accessibilityLabel={label} className="flex-row flex-wrap gap-2">
      {children}
    </View>
  );
}
