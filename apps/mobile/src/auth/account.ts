// Whose data is on this phone. The device database belongs to one account: it is kept when a
// session merely ends (an expired login), so nothing waiting to be backed up is lost, and cleared
// on sign-out or when someone else signs in.
import { clearLocalData } from '@/db/reset';
import type { Db } from '@/db/types';
import { useAi } from '@/features/capture/ai';
import { clearUnshared } from '@/features/family/unsharedInvite';
import { useFeedback } from '@/features/feedback/model';
import { useForwarding } from '@/features/forwarding/model';
import { nativeNotifications, notificationsSupported } from '@/notifications/native';
import { cancelAll } from '@/notifications/scheduler';
import { usePrefs } from '@/prefs/store';
import { useSnoozes } from '@/reminders/snoozes';

/**
 * Removes everything on this phone that belongs to the account. Bill files stay in the app's private
 * storage: until file backup exists they are the only copy, and only their own documents lead to
 * them (documentsFor). Deleting the account removes them (deleteKeptFiles).
 */
export async function wipePhone(db: Db): Promise<void> {
  // The account's reminders leave the phone with its data
  if (notificationsSupported) await cancelAll(db, nativeNotifications).catch(() => undefined);
  useSnoozes.getState().clear();
  useForwarding.getState().clear();
  useFeedback.getState().clear();
  useAi.setState({ status: null });
  clearUnshared();
  clearLocalData(db);
  usePrefs.getState().resetAccount();
}

/** Call before showing anything to a signed-in user: another account's data is cleared first */
export async function claimPhone(db: Db, userId: string): Promise<void> {
  const { accountId, setAccountId } = usePrefs.getState();
  if (accountId === userId) return;
  if (accountId) await wipePhone(db);
  setAccountId(userId);
}
