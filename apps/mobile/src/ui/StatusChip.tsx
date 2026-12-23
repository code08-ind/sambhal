import { View } from 'react-native';
import type { CoverageStatus } from '@sambhal/shared';
import { useTheme } from '@/theme/ThemeProvider';
import { Text, type Tone } from './Text';

const style: Record<CoverageStatus, { bg: string; dot: string; tone: Tone; border: string }> = {
  covered: {
    bg: 'bg-covered-50',
    dot: 'bg-covered-dot',
    tone: 'covered-600',
    border: 'border-covered-600',
  },
  expiring: {
    bg: 'bg-expiring-50',
    dot: 'bg-expiring-dot',
    tone: 'expiring-700',
    border: 'border-expiring-700',
  },
  expired: {
    bg: 'bg-expired-50',
    dot: 'bg-expired-dot',
    tone: 'expired-700',
    border: 'border-expired-700',
  },
};

/** Status chip (section 5.4): dot plus words, never colour alone. High contrast adds a 1.5 dp border. */
export function StatusChip({ status, label }: { status: CoverageStatus; label: string }) {
  const s = style[status];
  const { name } = useTheme();
  return (
    <View
      className={`min-h-6 flex-row items-center gap-1.5 self-start rounded-pill px-2.5 ${s.bg} ${name === 'highContrast' ? `border-[1.5px] ${s.border}` : ''}`}
    >
      <View className={`h-1.5 w-1.5 rounded-pill ${s.dot}`} />
      <Text variant="caption" weight="500" tone={s.tone}>
        {label}
      </Text>
    </View>
  );
}
