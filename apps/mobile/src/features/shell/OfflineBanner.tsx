// "You are offline" with how many changes are waiting (Designs/Offline), on Home. The same card also
// says when the phone is online but changes have waited over a day: otherwise nobody would know.
import { Pressable, View } from 'react-native';
import { useBackedUp, useOffline, usePendingIds } from '@/sync/offline';
import { syncNow } from '@/sync/runner';
import { useTheme } from '@/theme/ThemeProvider';
import { Text, useUi } from '@/ui';
import { CloudOff } from '@/ui/icons';

const CARD = 'min-h-12 flex-row items-center gap-3 rounded-lg bg-expiring-50 px-4 py-3';

export function OfflineBanner() {
  const { t } = useUi();
  const { palette } = useTheme();
  const offline = useOffline();
  const pending = usePendingIds().size;
  const { stale } = useBackedUp();
  if (!offline && !(stale && pending)) return null;
  const icon = <CloudOff size={20} color={palette.expiring700} />;
  if (!offline) {
    return (
      <Pressable accessibilityRole="button" onPress={() => void syncNow()} className={CARD}>
        {icon}
        <Text variant="body" tone="expiring-700" className="flex-1">
          {t('offline.stale', { count: pending })}
        </Text>
      </Pressable>
    );
  }
  return (
    <View accessibilityRole="alert" accessibilityLiveRegion="polite" className={CARD}>
      {icon}
      <View className="flex-1 gap-2">
        <Text variant="body" tone="expiring-700">
          {t('offline.banner')}
        </Text>
        {pending ? (
          <View className="self-start rounded-pill bg-surface px-3 py-1">
            <Text variant="label" tone="expiring-700" tabular>
              {t('offline.pending', { count: pending })}
            </Text>
          </View>
        ) : null}
      </View>
    </View>
  );
}
