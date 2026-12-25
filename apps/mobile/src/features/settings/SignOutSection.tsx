// Sign out (Designs/sign_out). Before signing out it tries to back up waiting changes; if some are
// still not backed up (offline), it says so and asks again, since signing out clears this phone's copy.
import { useState } from 'react';
import { View } from 'react-native';
import { signOut } from '@/auth/signOut';
import { useToWelcome } from '@/auth/toWelcome';
import { report } from '@/lib/monitoring';
import { runBackup } from '@/features/backup/engine';
import { db } from '@/db/client';
import { listFiles } from '@/features/backup/model';
import { useBackup } from '@/features/backup/store';
import { privateCount } from '@/features/private/model';
import { pendingCount } from '@/sync/local';
import { syncNow } from '@/sync/runner';
import { BottomSheet, Button, Text, useUi } from '@/ui';

const countOnlyHere = () =>
  listFiles(db).filter((f) => f.localUri && f.doc.upload_state !== 'uploaded').length;

/** `onLeaving`: the login is about to end, and this must stay on the screen until Welcome */
export function SignOutSection({ onLeaving }: { onLeaving?: () => void }) {
  const { t } = useUi();
  const toWelcome = useToWelcome();
  const [confirming, setConfirming] = useState(false);
  const [pending, setPending] = useState(0);
  const [busy, setBusy] = useState(false);
  // Bills that are only on this phone
  const [onlyHere, setOnlyHere] = useState(countOnlyHere);
  const backupOn = useBackup((s) => s.status?.available === true);
  // The key to them leaves the phone with the account (auth/account.ts)
  const [hasPrivate] = useState(() => privateCount(db) > 0);

  async function confirm() {
    setBusy(true);
    if (pending === 0) {
      await syncNow({ leaving: true });
      await runBackup().catch(() => undefined);
      setOnlyHere(countOnlyHere());
      const left = pendingCount(db);
      if (left > 0) {
        setPending(left);
        setBusy(false);
        return; // show the warning; the next tap signs out anyway
      }
    }
    onLeaving?.();
    // The login is over even if clearing the phone failed: claimPhone clears it for the next person
    await signOut(db).catch((e: unknown) => report(e, 'signing out'));
    toWelcome();
  }

  const close = () => {
    if (busy) return; // it is happening
    setConfirming(false);
    setPending(0);
  };
  return (
    <>
      <Button
        label={t('auth.signOut')}
        variant="destructive"
        block
        onPress={() => setConfirming(true)}
      />
      <BottomSheet
        visible={confirming}
        onClose={close}
        title={t('auth.signOutTitle')}
        footer={
          <View className="gap-2">
            <Button
              label={pending > 0 ? t('auth.signOutAnyway') : t('auth.signOut')}
              variant="destructive"
              block
              loading={busy}
              onPress={() => void confirm()}
            />
            <Button label={t('common.cancel')} variant="secondary" block onPress={close} />
          </View>
        }
      >
        <View className="gap-3">
          <Text variant="body" tone="ink-600">
            {t('auth.signOutBody')}
          </Text>
          {onlyHere ? (
            <Text variant="body" tone="ink-600">
              {backupOn ? t('auth.filesStayCount', { count: onlyHere }) : t('auth.filesStay')}
            </Text>
          ) : null}
          {hasPrivate ? (
            <Text variant="body" tone="ink-600">
              {t('auth.privateWarning')}
            </Text>
          ) : null}
          {pending > 0 ? (
            <Text variant="body" tone="expired-700">
              {t('auth.pendingWarning', { count: pending })}
            </Text>
          ) : null}
        </View>
      </BottomSheet>
    </>
  );
}
