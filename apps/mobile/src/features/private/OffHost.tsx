// "Did you turn off extra private for X on your other phone?" The server says a thing is no longer
// private and this phone didn't do that: only the person knows whether it is true, so until they
// answer nothing of the thing leaves the phone (rows.ts). One thing at a time.
import { router, usePathname } from 'expo-router';
import { useMemo, useState } from 'react';
import { useSession } from '@/auth/session';
import { dataChanged, useDataVersion } from '@/data/changes';
import { db } from '@/db/client';
import { ConfirmDialog } from '@/features/family/ConfirmDialog';
import { syncNow } from '@/sync/runner';
import { toast, useUi } from '@/ui';
import { LockOpen } from '@/ui/icons';
import { usePrivateKey } from './key';
import { askedAbout, believeOff, keepPrivate } from './store';

export function OffHost() {
  const { t } = useUi();
  const version = useDataVersion((s) => s.version);
  const signedIn = useSession((s) => s.session !== null);
  const hasKey = usePrivateKey((s) => s.key !== null);
  const path = usePathname();
  const [later, setLater] = useState<ReadonlySet<string>>(new Set());
  const thing = useMemo(
    () => (signedIn ? askedAbout(db).find((i) => hasKey || !later.has(i.id)) : undefined),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- version is the signal to re-read
    [version, signedIn, later, hasKey],
  );
  // Not over the screen it may lead to
  if (!thing || path.startsWith('/private/')) return null;
  const name = thing.locked ? t('private.lockedName') : thing.name;

  return (
    <ConfirmDialog
      icon={LockOpen}
      title={t('private.offTitle', { name })}
      body={t('private.offBody')}
      action={t('private.offYes')}
      cancel={t('private.offNo')}
      onConfirm={() => {
        believeOff(db, thing.id);
        dataChanged();
        toast({ message: t('private.turnedOff', { name }) });
        void syncNow();
      }}
      onClose={() => {
        if (thing.locked || !hasKey) {
          // Locking it again takes the key. The question comes back once this phone has it.
          setLater(new Set([...later, thing.id]));
          router.push('/private/open');
          return;
        }
        keepPrivate(db, thing.id);
        dataChanged();
        toast({ message: t('private.offKept', { name }) });
        void syncNow();
      }}
    />
  );
}
