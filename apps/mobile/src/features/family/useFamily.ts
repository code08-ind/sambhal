import { useMemo } from 'react';
import { useSession } from '@/auth/session';
import { useDataVersion } from '@/data/changes';
import { db } from '@/db/client';
import { personalVaultId } from '@/features/items/model';
import { canEditVault, getFamily } from './model';

/** The user's family vault (or null), and what they may change. Re-read after any change or sync. */
export function useFamily() {
  const version = useDataVersion((s) => s.version);
  const userId = useSession((s) => s.session?.user.id ?? null);
  return useMemo(
    () => {
      const family = getFamily(db, userId);
      const personal = userId ? personalVaultId(db, userId) : null;
      return {
        family,
        /** The user's own vault */
        personal,
        /** The family vault, when the user may add to it */
        writable: family && family.me.role !== 'viewer' ? family : null,
        canEdit: (vaultId: string) => canEditVault(db, userId, vaultId),
      };
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps -- version is the signal to re-read
    [version, userId],
  );
}
