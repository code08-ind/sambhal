// An invite opened before signing in: kept until the person has an account and is past onboarding.
import Storage from 'expo-sqlite/kv-store';

const KEY = 'sambhal-pending-invite';

export const keepInvite = (code: string) => Storage.setItemSync(KEY, code);

/** The kept code, once */
export function takeInvite(): string | null {
  const code = Storage.getItemSync(KEY);
  if (code) Storage.removeItemSync(KEY);
  return code;
}
