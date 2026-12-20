// Where a bill is, on the right of its row (Designs/Item Detail - Document states). Nothing while file
// backup is off.
import type { TFunction } from 'i18next';
import { View } from 'react-native';
import type { ItemDocument } from '@/features/capture/documents';
import { fileExists } from '@/features/capture/native';
import { useTheme } from '@/theme/ThemeProvider';
import { Text, useUi } from '@/ui';
import { Clock, CloudCheck, Download } from '@/ui/icons';
import { hasFailed } from './model';
import { Ring, useBackupHold } from './parts';
import { useBackup } from './store';

export type BillState =
  | { is: 'safe' | 'remote' | 'elsewhere' | 'waiting' | 'wifi' | 'offline' | 'full' | 'failed' }
  | { is: 'moving'; part: number };

/** Null while file backup is off */
export function useBillStates(): ((d: ItemDocument) => BillState) | null {
  const on = useBackup((s) => s.status?.available === true);
  const progress = useBackup((s) => s.progress);
  const full = useBackup((s) => s.full !== null);
  const hold = useBackupHold();
  if (!on) return null;
  return (d) => {
    const part = progress[d.id];
    if (part !== undefined) return { is: 'moving', part };
    const here = d.localUri !== null && fileExists(d.localUri);
    if (d.upload_state === 'uploaded') return { is: here ? 'safe' : 'remote' };
    if (!here) return { is: 'elsewhere' };
    if (hasFailed({ local: d.localState, attempts: d.attempts })) return { is: 'failed' };
    return { is: hold ?? (full ? 'full' : 'waiting') };
  };
}

export const stateText = (s: BillState, t: TFunction): string =>
  s.is === 'moving' ? `${Math.round(s.part * 100)}%` : t(`backup.state.${s.is}`);

export function DocumentStatus({ state }: { state: BillState }) {
  const { t } = useUi();
  const { palette } = useTheme();
  if (state.is === 'safe') return <CloudCheck size={18} color={palette.covered600} />;
  return (
    <View className="max-w-[45%] flex-row items-center gap-1.5">
      {state.is === 'moving' ? (
        <Ring part={state.part} />
      ) : state.is === 'remote' ? (
        <Download size={16} color={palette.ink600} />
      ) : (
        <Clock size={16} color={palette.ink600} />
      )}
      <Text variant="caption" tone="ink-600" tabular className="shrink">
        {stateText(state, t)}
      </Text>
    </View>
  );
}
