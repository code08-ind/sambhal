// The account key on this phone (extra-private things): kept in the Keychain or Keystore, and in memory
// while the app runs, for sync to seal and open rows. It leaves the phone only locked with the recovery
// code (the server's copy) or encrypted to another of the person's phones (handover.ts).
import { getRandomBytes } from 'expo-crypto';
import { create } from 'zustand';
import { secureStorage } from '@/lib/secureStorage';
import { fromBase64, keyId, toBase64 } from './crypto';

export const randomBytes = (n: number) => getRandomBytes(n);

export const usePrivateKey = create<{ key: Uint8Array | null; userId: string | null }>(() => ({
  key: null,
  userId: null,
}));

const slot = (userId: string) => `sambhal.private.${userId}`;

/** The key, when this phone has it, for whoever is signed in */
export const accountKey = () => usePrivateKey.getState().key;

/** Reads the signed-in account's key from secure storage (once a session starts) */
export async function loadKey(userId: string): Promise<void> {
  if (usePrivateKey.getState().userId === userId) return;
  const saved = await secureStorage.getItem(slot(userId)).catch(() => null);
  const key = saved ? fromBase64(saved) : null;
  usePrivateKey.setState({ userId, key: key?.length === 32 ? key : null });
}

export async function keepKey(userId: string, key: Uint8Array): Promise<void> {
  await secureStorage.setItem(slot(userId), toBase64(key));
  usePrivateKey.setState({ userId, key });
}

/** On signing out: the next sign-in here needs the recovery code or another phone */
export async function forgetKey(userId: string | null): Promise<void> {
  usePrivateKey.setState({ key: null, userId: null });
  if (userId) await secureStorage.removeItem(slot(userId)).catch(() => undefined);
}

export const thisKeyId = () => {
  const k = accountKey();
  return k ? keyId(k) : null;
};
