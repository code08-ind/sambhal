// What file backup is doing (features/backup/engine.ts), and this phone's choices about it.
import Storage from 'expo-sqlite/kv-store';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export interface BackupStatus {
  /** False until the server has file storage: the app then says nothing about file backup */
  available: boolean;
  /** Bytes, in the vaults this person owns */
  used?: number;
  limit?: number;
}

interface Saved {
  status: BackupStatus | null;
  wifiOnly: boolean;
  /** Download every bill, not only the newer ones */
  keepAll: boolean;
  /** The account whose bills have been looked for on this phone (the "Bringing back" screen) */
  welcomedFor: string | null;
  /** When "Backup storage is full" was last shown */
  fullShownAt: string | null;
}

interface Backup extends Saved {
  running: boolean;
  /** Document id to how much of it has gone up or come down, 0 to 1 */
  progress: Record<string, number>;
  /** The last upload was refused because the storage is full. `mine`: it is this person's own. */
  full: { mine: boolean } | null;
  fullSheet: boolean;
  /** Bills whose upload has just failed for the first time: said once, with Retry */
  notSent: readonly string[];
  /** Bills to bring back on a new phone */
  restoring: boolean;
  set: (change: Partial<Saved>) => void;
  /** On sign-out: forgets the account, keeps this phone's choices */
  clear: () => void;
}

export const useBackup = create<Backup>()(
  persist(
    (set) => ({
      status: null,
      wifiOnly: true,
      keepAll: false,
      welcomedFor: null,
      fullShownAt: null,
      running: false,
      progress: {},
      full: null,
      fullSheet: false,
      notSent: [],
      restoring: false,
      set: (change) => set(change),
      clear: () =>
        set({
          status: null,
          welcomedFor: null,
          fullShownAt: null,
          progress: {},
          full: null,
          fullSheet: false,
          notSent: [],
          restoring: false,
        }),
    }),
    {
      name: 'sambhal-backup',
      version: 1,
      partialize: ({ status, wifiOnly, keepAll, welcomedFor, fullShownAt }): Saved => ({
        status,
        wifiOnly,
        keepAll,
        welcomedFor,
        fullShownAt,
      }),
      storage: createJSONStorage(() => ({
        getItem: (key) => Storage.getItemSync(key),
        setItem: (key, value) => Storage.setItemSync(key, value),
        removeItem: (key) => {
          Storage.removeItemSync(key);
        },
      })),
    },
  ),
);
