// File backup's own appearances, over whichever tab is open: "Backup storage is full" (Designs/Storage
// full), at most once a week, and the "Bringing back your bills" screen on a new phone.
import { router, usePathname } from 'expo-router';
import { useEffect } from 'react';
import { Pressable, View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { BottomSheet, Button, Text, toast, useUi } from '@/ui';
import { ChevronRight, CloudAlert, FolderOpen, Sparkles } from '@/ui/icons';
import { retryUpload } from './engine';
import { formatBytes } from './model';
import { Bar } from './parts';
import { useBackup } from './store';

export function StorageFullSheet({ onClose }: { onClose: () => void }) {
  const { t } = useUi();
  const { palette } = useTheme();
  const limit = formatBytes(useBackup((s) => s.status?.limit ?? 0));
  const used = formatBytes(useBackup((s) => s.status?.used ?? 0));
  const largest = () => {
    onClose();
    router.push('/settings/backup-files');
  };
  const rows = [
    { icon: FolderOpen, label: t('backup.largest'), onPress: largest, plus: false },
    {
      icon: Sparkles,
      label: t('freeLimit.plans'),
      onPress: () => {
        onClose();
        router.push('/plans');
      },
      plus: true,
    },
  ];
  return (
    <BottomSheet visible onClose={onClose} title={t('backup.fullTitle')}>
      <View className="gap-4">
        <View className="flex-row items-start gap-4">
          <View className="h-12 w-12 items-center justify-center rounded-pill bg-expiring-50">
            <CloudAlert size={24} color={palette.expiring700} strokeWidth={1.75} />
          </View>
          <Text variant="body" tone="ink-600" className="flex-1">
            {t('backup.fullBody')}
          </Text>
        </View>
        <View className="gap-2">
          <Bar part={1} full label={t('backup.used', { used, limit })} />
          <Text variant="body" tone="expiring-700" tabular>
            {t('backup.used', { used, limit })}
          </Text>
        </View>
        <View className="rounded-lg bg-surface-2 px-4">
          {rows.map(({ icon: Icon, label, onPress, plus }, n) => (
            <Pressable
              key={label}
              accessibilityRole="button"
              accessibilityLabel={plus ? `${label}, Plus` : label}
              onPress={onPress}
              className={`min-h-14 flex-row items-center gap-3 py-2 ${n ? 'border-t border-line' : ''}`}
            >
              <Icon size={20} color={palette.ink900} strokeWidth={1.75} />
              <Text variant="body" className="shrink">
                {label}
              </Text>
              {plus ? (
                <View className="rounded-pill px-2 py-0.5" style={{ backgroundColor: '#F5B400' }}>
                  <Text variant="caption" weight="600" style={{ color: '#111214' }}>
                    Plus
                  </Text>
                </View>
              ) : null}
              <View className="flex-1 items-end">
                <ChevronRight size={20} color={palette.ink600} />
              </View>
            </Pressable>
          ))}
        </View>
        <View className="gap-2">
          <Button label={t('backup.makeSpace')} block onPress={largest} />
          <Button label={t('freeLimit.notNow')} variant="ghost" block onPress={onClose} />
        </View>
      </View>
    </BottomSheet>
  );
}

export function BackupHost() {
  const { t } = useUi();
  const { restoring, fullSheet, notSent } = useBackup();
  useEffect(() => {
    if (!notSent.length) return;
    useBackup.setState({ notSent: [] });
    toast({
      message: t('toast.notSent', { count: notSent.length }),
      problem: true,
      action: { label: t('backup.tryAgain'), onPress: () => void retryUpload(...notSent) },
    });
  }, [notSent, t]);
  const path = usePathname();
  useEffect(() => {
    if (!restoring) return;
    useBackup.setState({ restoring: false });
    // Never over something the person has already started: the bills come by themselves
    if (path === '/home') router.push('/restore');
  }, [restoring, path]);
  return fullSheet ? (
    <StorageFullSheet onClose={() => useBackup.setState({ fullSheet: false })} />
  ) : null;
}
