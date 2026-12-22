// How the last sync went, for the screens
import { create } from 'zustand';

interface SyncStatus {
  running: boolean;
  lastSyncedAt: string | null;
  /** The server needs a newer app (426) */
  upgradeRequired: boolean;
  lastError: string | null;
}

export const useSyncStatus = create<SyncStatus>(() => ({
  running: false,
  lastSyncedAt: null,
  upgradeRequired: false,
  lastError: null,
}));
