// Sign out (Designs/sign_out). Before signing out it tries to back up waiting changes; if some are
// still not backed up (offline), it says so and asks again, since signing out clears this phone's copy.
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { signOut } from '@/auth/signOut';
import { db } from '@/db/client';
import { local_files } from '@/db/schema';
import { pendingCount } from '@/sync/local';
import { syncNow } from '@/sync/runner';
import { Button, Card, Text, useUi } from '@/ui';

export function SignOutSection() {
  const { t } = useUi();
  const [confirming, setConfirming] = useState(false);
  const [pending, setPending] = useState(0);
  const [busy, setBusy] = useState(false);
  const [hasLocalFiles] = useState(() => !!db.select().from(local_files).limit(1).get());

  async function confirm() {
    setBusy(true);
    if (pending === 0) {
      await syncNow();
      const left = pendingCount(db);
      if (left > 0) {
        setPending(left);
        setBusy(false);
        return; // show the warning; the next tap signs out anyway
      }
    }
    await signOut(db);
    setBusy(false);
    router.replace('/welcome');
  }

  if (!confirming) {
    return (
      <Button
        label={t('auth.signOut')}
        variant="destructive"
        block
        onPress={() => setConfirming(true)}
      />
    );
  }

  return (
    <Card className="gap-4" accessibilityRole="alert">
      <Text variant="title">{t('auth.signOutTitle')}</Text>
      <Text variant="body" tone="ink-600">
        {t('auth.signOutBody')}
      </Text>
      {hasLocalFiles ? (
        <Text variant="body" tone="ink-600">
          {t('auth.filesStay')}
        </Text>
      ) : null}
      {pending > 0 ? (
        <Text variant="body" tone="expired-700">
          {t('auth.pendingWarning', { count: pending })}
        </Text>
      ) : null}
      {/* Dialog pattern (section 5.12): two buttons, the destructive one on the right */}
      <View className="flex-row gap-3">
        <View className="flex-1">
          <Button
            label={t('common.cancel')}
            variant="secondary"
            block
            onPress={() => {
              setConfirming(false);
              setPending(0);
            }}
          />
        </View>
        <View className="flex-1">
          <Button
            label={pending > 0 ? t('auth.signOutAnyway') : t('auth.signOut')}
            variant="destructive"
            block
            loading={busy}
            onPress={() => void confirm()}
          />
        </View>
      </View>
    </Card>
  );
}
