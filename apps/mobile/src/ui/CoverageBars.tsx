import { View } from 'react-native';
import { type CoverageStatus, filledBars } from '@sambhal/shared';
import { useTheme } from '@/theme/ThemeProvider';
import { GrowUp } from './motion';

const fillClass: Record<CoverageStatus, string> = {
  covered: 'bg-covered-dot',
  expiring: 'bg-expiring-dot',
  expired: 'bg-expired-dot',
};

export interface CoverageBarsProps {
  /** Share of coverage time left, 0 to 1 */
  share: number;
  status: CoverageStatus;
  /** 'detail': 20 bars, 48 tall. 'mini': 10 thinner bars, 20 tall (section 5.6), so a name fits beside them */
  size?: 'detail' | 'mini';
  /** Spoken summary, e.g. "Warranty: 723 days left, until 27 November 2028, 99 percent remaining." */
  accessibilityLabel: string;
  /**
   * Fill the space it is given (up to the spec's 234 dp), shrinking the gaps between the 6 dp bars,
   * so the meter fits beside a 3-digit day count on narrow phones
   */
  fit?: boolean;
}

/** The signature meter: a row of rounded vertical bars, filled for the share of time left */
export function CoverageBars({
  share,
  status,
  size = 'detail',
  accessibilityLabel,
  fit,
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
      className={
        fit
          ? 'h-12 max-w-[234px] flex-1 flex-row items-end justify-between'
          : `flex-row items-end ${size === 'mini' ? 'h-5 gap-0.5' : 'h-12 gap-1.5'}`
      }
      testID="coverage-bars"
    >
      {Array.from({ length: count }, (_, i) => {
        const bar = {
          testID: i < filled ? 'bar-filled' : 'bar-empty',
          className: `${size === 'mini' ? 'w-1' : 'w-1.5'} rounded-[3px] ${i < filled ? fillClass[status] : empty}`,
        };
        // In a list they don't grow: ten moving bars for each card that scrolls into view
        return size === 'mini' ? (
          <View key={i} {...bar} style={{ height: 20 }} />
        ) : (
          <GrowUp key={i} {...bar} delay={i * 20} height={48} />
        );
      })}
    </View>
  );
}
