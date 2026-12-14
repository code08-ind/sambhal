import type { LucideIcon } from './icons';
import { Pressable, View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';

/** 48 dp round button with one icon (section 5.1); always has a spoken label */
export function IconButton({
  icon: Icon,
  label,
  onPress,
  badge,
  variant = 'surface',
}: {
  icon: LucideIcon;
  label: string;
  onPress?: () => void;
  badge?: boolean;
  /** 'primary': ink fill, for the screen's main action (Designs/Renewals "+") */
  variant?: 'surface' | 'primary';
}) {
  const { palette } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      className={`h-12 w-12 items-center justify-center rounded-pill ${variant === 'primary' ? 'bg-primary' : 'bg-surface'} active:opacity-80`}
    >
      <Icon
        size={24}
        color={variant === 'primary' ? palette.onPrimary : palette.ink900}
        strokeWidth={1.75}
      />
      {badge ? <View className="absolute right-3 top-3 h-2 w-2 rounded-pill bg-brand-600" /> : null}
    </Pressable>
  );
}
