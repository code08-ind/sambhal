// What has been read in Notifications. Only on this phone: the list itself is made from what is saved.
import Storage from 'expo-sqlite/kv-store';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

interface Inbox {
  /** Everything up to this local stamp was marked read */
  readUpTo: string | null;
  /** Opened one by one since */
  opened: string[];
  open: (id: string) => void;
  readAll: (now: string) => void;
  /** On sign-out */
  clear: () => void;
}

const empty = { readUpTo: null, opened: [] };

export const useInbox = create<Inbox>()(
  persist(
    (set) => ({
      ...empty,
      open: (id) =>
        set((s) => (s.opened.includes(id) ? s : { opened: [...s.opened, id].slice(-200) })),
      readAll: (now) => set({ readUpTo: now, opened: [] }),
      clear: () => set(empty),
    }),
    {
      name: 'sambhal-inbox',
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
