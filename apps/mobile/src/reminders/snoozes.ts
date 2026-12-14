// "Remind tomorrow" / Snooze: one extra reminder for a renewal or coverage, kept on this phone.
import { addDays, fireTime, localToday, type ReminderSettings } from '@sambhal/shared';
import Storage from 'expo-sqlite/kv-store';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export type SourceTable = 'coverages' | 'renewals';
export const sourceKey = (table: SourceTable, id: string) => `${table}:${id}`;

interface Snoozes {
  /** 'renewals:<id>' -> local 'YYYY-MM-DDTHH:MM' it fires */
  at: Record<string, string>;
  set: (key: string, stamp: string | null) => void;
  clear: () => void;
}

export const useSnoozes = create<Snoozes>()(
  persist(
    (set) => ({
      at: {},
      set: (key, stamp) =>
        set((s) => {
          const at = { ...s.at };
          if (stamp) at[key] = stamp;
          else delete at[key];
          return { at };
        }),
      clear: () => set({ at: {} }),
    }),
    {
      name: 'sambhal-snoozes',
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

/** Snoozes until tomorrow at the reminder time (out of quiet hours). Returns when it fires. */
export function snoozeUntilTomorrow(
  table: SourceTable,
  id: string,
  settings: Pick<ReminderSettings, 'time' | 'quietStart' | 'quietEnd'>,
  now = new Date(),
): string {
  const stamp = `${addDays(localToday(now), 1)}T${fireTime(settings.time, settings.quietStart, settings.quietEnd)}`;
  useSnoozes.getState().set(sourceKey(table, id), stamp);
  return stamp;
}
