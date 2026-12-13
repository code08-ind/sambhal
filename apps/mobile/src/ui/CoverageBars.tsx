import { View } from 'react-native';
import { type CoverageStatus, filledBars } from '@sambhal/shared';
import { useTheme } from '@/theme/ThemeProvider';

const fillClass: Record<CoverageStatus, string> = {
  covered: 'bg-covered-dot',
  expiring: 'bg-expiring-dot',
  expired: 'bg-expired-dot',
};

export interface CoverageBarsProps {
  /** Share of coverage time left, 0 to 1 */
  share: number;
  status: CoverageStatus;
  /** 'detail': 20 bars, 64 tall. 'mini': 10 bars, 20 tall (section 5.6) */
  size?: 'detail' | 'mini';
  /** Spoken summary, e.g. "Warranty: 723 days left, until 27 November 2028, 99 percent remaining." */
  accessibilityLabel: string;
}

/** The signature meter: a row of rounded vertical bars, filled for the share of time left */
export function CoverageBars({
  share,
  status,
  size = 'detail',
  accessibilityLabel,
}: CoverageBarsProps) {
  const { name } = useTheme();
  const count = size === 'detail' ? 20 : 10;
  // Empty bars: line in light, surface-2 in dark (section 5.6)
  const empty = name === 'dark' ? 'bg-surface-2' : 'bg-line';
  const filled = filledBars(share, count);
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={accessibilityLabel}
      className="flex-row items-end gap-1.5"
      testID="coverage-bars"
    >
      {Array.from({ length: count }, (_, i) => (
        <View
          key={i}
          testID={i < filled ? 'bar-filled' : 'bar-empty'}
          className={`w-1.5 rounded-[3px] ${i < filled ? fillClass[status] : empty}`}
          style={{ height: size === 'detail' ? 64 : 20 }}
        />
      ))}
    </View>
  );
}
