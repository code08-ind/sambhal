// Whether the phone is offline, and what is waiting to be backed up (Designs/Offline).
import { useNetworkState } from 'expo-network';
import { useEffect, useMemo, useRef } from 'react';
import { useDataVersion } from '@/data/changes';
import { db } from '@/db/client';
import { outbox } from '@/db/schema';
import { backedUp } from './backedUp';
import { useSyncStatus } from './status';

/** True only when the phone says so; unknown counts as online */
export function useOffline(): boolean {
  const n = useNetworkState();
  return n.isConnected === false || n.isInternetReachable === false;
}

/** Ids of rows changed on this phone and not yet on the server */
export function usePendingIds(): Set<string> {
  const version = useDataVersion((s) => s.version);
  return useMemo(
    () =>
      new Set(
        db
          .select({ id: outbox.row_id })
          .from(outbox)
          .all()
          .map((r) => r.id),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- version is the signal to re-read
    [version],
  );
}

/** Calls `fn` when the connection comes back */
export function useBackOnline(fn: () => void): void {
  const offline = useOffline();
  const was = useRef(offline);
  useEffect(() => {
    if (was.current && !offline) fn();
    was.current = offline;
  }, [offline, fn]);
}

/** When this phone last had a full sync, and whether changes have waited too long for one */
export function useBackedUp(): { last: string | null; stale: boolean } {
  const version = useDataVersion((s) => s.version);
  const failing = useSyncStatus((s) => s.lastError !== null);
  // A sync that brought nothing doesn't raise the version
  const synced = useSyncStatus((s) => s.lastSyncedAt);
  return useMemo(
    () => backedUp(db, failing),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- version is the signal to re-read
    [version, failing, synced],
  );
}
