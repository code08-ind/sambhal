import type { ReactNode } from 'react';
import { View, type ViewProps } from 'react-native';
import { OnCardProvider } from './onCard';
import { useTheme } from '@/theme/ThemeProvider';

/** Base card: surface, radius 24, padding 20 (section 5.5). High contrast adds a 1 dp ink outline (section 2.3). */
export function Card({
  children,
  className,
  flush,
  ...rest
}: ViewProps & {
  children: ReactNode;
  className?: string;
  /** No padding, for content that brings its own */ flush?: boolean;
}) {
  const { name } = useTheme();
  return (
    <View
      {...rest}
      className={`rounded-lg bg-surface ${flush ? '' : 'p-4'} ${name === 'highContrast' ? 'border border-ink-900' : ''} ${className ?? ''}`}
    >
      <OnCardProvider value={true}>{children}</OnCardProvider>
    </View>
  );
}
