import type { LucideIcon } from './icons';
import { Pressable, View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';

/** 44 dp round button with one icon (section 5.1); always has a spoken label */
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
  /** 'primary': ink fill, for the screen's main action (Designs/Renewals "+"); 'plain': no fill, in a row */
  variant?: 'surface' | 'primary' | 'plain';
}) {
  const { palette, name } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      className={`h-11 w-11 items-center justify-center rounded-pill ${variant === 'primary' ? 'bg-primary' : variant === 'surface' ? `bg-surface ${name === 'highContrast' ? 'border border-ink-900' : ''}` : ''} active:opacity-80`}
    >
      <Icon
        size={20}
        color={variant === 'primary' ? palette.onPrimary : palette.ink900}
        strokeWidth={1.75}
      />
      {badge ? (
        <View className="absolute right-2.5 top-2.5 h-2 w-2 rounded-pill bg-brand-600" />
      ) : null}
    </Pressable>
  );
}
