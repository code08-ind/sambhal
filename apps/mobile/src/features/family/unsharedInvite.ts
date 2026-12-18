// An invite that was shown but not shared: shown again next time, also after a restart, rather than
// leaving another "Pending" behind each time the sheet is opened.
import Storage from 'expo-sqlite/kv-store';
import type { Invite } from './server';

const KEY = 'sambhal-unshared-invite';

export function getUnshared(vaultId: string): Invite | null {
  const saved = Storage.getItemSync(KEY);
  if (!saved) return null;
  const { vault, invite } = JSON.parse(saved) as { vault: string; invite: Invite };
  return vault === vaultId ? invite : null;
}

export function setUnshared(vaultId: string, invite: Invite): void {
  Storage.setItemSync(KEY, JSON.stringify({ vault: vaultId, invite }));
}

/** Once shared, and on sign-out */
export function clearUnshared(): void {
  Storage.removeItemSync(KEY);
}
