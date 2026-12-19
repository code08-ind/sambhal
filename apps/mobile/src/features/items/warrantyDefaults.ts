// The server's usual warranty periods (warranty_defaults; FR-ITEM-4), kept on the phone so the Add
// item form can suggest one offline. Not personal: they stay when the account signs out.
import type { WarrantyDefault } from '@sambhal/shared';
import Storage from 'expo-sqlite/kv-store';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { supabase } from '@/lib/supabase';

interface Defaults {
  rows: WarrantyDefault[];
  checkedAt: number;
}

export const useWarrantyDefaults = create<Defaults>()(
  persist((): Defaults => ({ rows: [], checkedAt: 0 }), {
    name: 'sambhal-warranty-defaults',
    storage: createJSONStorage(() => ({
      getItem: (key) => Storage.getItemSync(key),
      setItem: (key, value) => Storage.setItemSync(key, value),
      removeItem: (key) => {
        Storage.removeItemSync(key);
      },
    })),
  }),
);

const DAY_MS = 86_400_000;

/** Reads them again, at most once a day. Runs with sync; a failure waits for the next one. */
export async function refreshWarrantyDefaults(): Promise<void> {
  if (Date.now() - useWarrantyDefaults.getState().checkedAt < DAY_MS) return;
  const { data, error } = await supabase
    .from('warranty_defaults')
    .select('category, brand, part_name, months');
  if (!error) {
    useWarrantyDefaults.setState({ rows: data as WarrantyDefault[], checkedAt: Date.now() });
  }
}
