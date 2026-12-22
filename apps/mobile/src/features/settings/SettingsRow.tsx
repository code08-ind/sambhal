import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { Card, Text, useTight, useUi } from '@/ui';
import { ChevronRight, type LucideIcon } from '@/ui/icons';

/** A Settings row (Designs/Settings): round icon, label, value on the right, chevron */
export function SettingsRow({
  icon: Icon,
  label,
  value,
  onPress,
  right,
  last,
  danger,
}: {
  icon: LucideIcon;
  label: string;
  value?: string | null;
  onPress?: () => void;
  /** Replaces value and chevron (e.g. a switch) */
  right?: ReactNode;
  last?: boolean;
  danger?: boolean;
}) {
  const { simple } = useUi();
  const { palette } = useTheme();
  const tight = useTight();
  const under = !!value && !right && (tight || value.length > 12);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={value ? `${label}, ${value}` : label}
      onPress={onPress}
      style={{ minHeight: simple ? 72 : 64 }}
      className={`flex-row items-center gap-4 py-2 ${last ? '' : 'border-b border-line'}`}
    >
      <View
        className={`h-11 w-11 items-center justify-center rounded-pill ${danger ? 'bg-surface' : 'bg-surface-2'}`}
      >
        <Icon size={22} color={danger ? palette.expired700 : palette.ink900} strokeWidth={1.75} />
      </View>
      <View className="flex-1">
        <Text
          variant="bodyL"
          weight={danger ? '600' : undefined}
          tone={danger ? 'expired-700' : 'ink-900'}
        >
          {label}
        </Text>
        {under ? (
          <Text variant="body" tone="ink-600">
            {value}
          </Text>
        ) : null}
      </View>
      {right ?? (
        <>
          {value && !under ? (
            <Text variant="body" tone="ink-600" numberOfLines={1} className="max-w-[45%]">
              {value}
            </Text>
          ) : null}
          <ChevronRight size={20} color={danger ? palette.expired700 : palette.ink600} />
        </>
      )}
    </Pressable>
  );
}

export function RowGroup({ children }: { children: ReactNode }) {
  return <Card className="py-1">{children}</Card>;
}
