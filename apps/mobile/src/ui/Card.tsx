import type { ReactNode } from 'react';
import { View, type ViewProps } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';

/** Base card: surface, radius 24, padding 20 (section 5.5). High contrast adds a 1 dp ink outline (section 2.3). */
export function Card({
  children,
  className,
  ...rest
}: ViewProps & { children: ReactNode; className?: string }) {
  const { name } = useTheme();
  return (
    <View
      {...rest}
      className={`rounded-lg bg-surface p-5 ${name === 'highContrast' ? 'border border-ink-900' : ''} ${className ?? ''}`}
    >
      {children}
    </View>
  );
}
