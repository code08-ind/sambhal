// The helpers' numbers kept on this phone (helperPhone.ts). On its own, so that signing out can clear
// them without loading the database or sync.
import Storage from 'expo-sqlite/kv-store';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export interface HelperPhone {
  vault_id: string;
  member_id: string;
  helper_id: string;
  phone: string;
}

export const useHelperPhones = create<{ rows: HelperPhone[] }>()(
  persist((): { rows: HelperPhone[] } => ({ rows: [] }), {
    name: 'sambhal-helper-phones',
    storage: createJSONStorage(() => ({
      getItem: (key) => Storage.getItemSync(key),
      setItem: (key, value) => Storage.setItemSync(key, value),
      removeItem: (key) => {
        Storage.removeItemSync(key);
      },
    })),
  }),
);

/** Goes up when the answer of a request already on its way is out of date */
let turn = 0;
export const nextTurn = () => ++turn;
export const isTurn = (n: number) => n === turn;

export function clearHelperPhones(): void {
  nextTurn();
  useHelperPhones.setState({ rows: [] });
}
