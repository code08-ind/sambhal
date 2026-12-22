// Settings: changes the server refused, with Try again. Not in the designs: without it they would
// stay on this phone with nobody knowing.
import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { dataChanged, useDataVersion } from '@/data/changes';
import { db } from '@/db/client';
import { rejectedRows, retryRejected } from '@/sync/rejected';
import { syncNow } from '@/sync/runner';
import { useTheme } from '@/theme/ThemeProvider';
import { Button, Text, toast, useUi } from '@/ui';
import { CloudOff } from '@/ui/icons';

export function NotBackedUpCard() {
  const { t } = useUi();
  const { palette } = useTheme();
  const version = useDataVersion((s) => s.version);
  const [busy, setBusy] = useState(false);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- version is the signal to re-read
  const count = useMemo(() => rejectedRows(db).length, [version]);
  if (!count) return null;

  async function retry() {
    setBusy(true);
    retryRejected(db);
    await syncNow();
    dataChanged();
    setBusy(false);
    if (rejectedRows(db).length) toast({ message: t('notBackedUp.still'), problem: true });
  }

  return (
    <View className="gap-3 rounded-lg bg-expiring-50 p-5">
      <View className="flex-row items-start gap-3">
        <CloudOff size={22} color={palette.expiring700} />
        <Text variant="body" tone="expiring-700" className="flex-1">
          {t('notBackedUp.body', { count })}
        </Text>
      </View>
      <Button
        label={t('notBackedUp.retry')}
        variant="secondary"
        size="M"
        loading={busy}
        onPress={() => void retry()}
      />
    </View>
  );
}
