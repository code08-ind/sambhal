import { View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { useNetworkState } from 'expo-network';
import { useTheme } from '@/theme/ThemeProvider';
import { useOffline } from '@/sync/offline';
import { onMobileData } from './engine';
import { useBackup } from './store';

/** One-colour bar, 0 to 1 */
export function Bar({
  part,
  label,
  full,
  on = 'bg-surface-2',
}: {
  part: number;
  label: string;
  /** Amber: the storage is full */
  full?: boolean;
  /** The track's colour, which depends on what it lies on */
  on?: string;
}) {
  const percent = Math.round(Math.min(Math.max(part, 0), 1) * 100);
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityValue={{ min: 0, max: 100, now: percent }}
      className={`h-2 w-full overflow-hidden rounded-pill ${full ? 'bg-expiring-50' : on}`}
    >
      <View
        className={`h-2 rounded-pill ${full ? 'bg-expiring-dot' : 'bg-brand-600'}`}
        // Anything above zero can be seen
        style={{ width: `${part > 0 ? Math.max(percent, 2) : 0}%` }}
      />
    </View>
  );
}

const R = 7.5;
const AROUND = 2 * Math.PI * R;

/** How much of one bill has gone */
export function Ring({ part }: { part: number }) {
  const { palette } = useTheme();
  const ring = { cx: 10, cy: 10, r: R, fill: 'none', strokeWidth: 2 };
  return (
    <Svg width={20} height={20} viewBox="0 0 20 20" style={{ transform: [{ rotate: '-90deg' }] }}>
      <Circle {...ring} stroke={palette.line} />
      <Circle
        {...ring}
        stroke={palette.brand600}
        strokeDasharray={AROUND}
        strokeDashoffset={AROUND * (1 - part)}
        strokeLinecap="round"
      />
    </Svg>
  );
}

/** Why nothing is going up or down right now, if something is in the way */
export function useBackupHold(): 'offline' | 'wifi' | null {
  const offline = useOffline();
  const { type } = useNetworkState();
  const wifiOnly = useBackup((s) => s.wifiOnly);
  return offline ? 'offline' : wifiOnly && onMobileData(type) ? 'wifi' : null;
}
