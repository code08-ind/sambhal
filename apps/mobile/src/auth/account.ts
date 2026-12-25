// Whose data is on this phone. The device database belongs to one account: it is kept when a
// session merely ends (an expired login), so nothing waiting to be backed up is lost, and cleared
// on sign-out or when someone else signs in.
import { clearLocalData } from '@/db/reset';
import type { Db } from '@/db/types';
import { useAsk, useLetters } from '@/features/ask/store';
import { keptName, listFiles } from '@/features/backup/model';
import { useBackup } from '@/features/backup/store';
import { useAi } from '@/features/capture/ai';
import { deleteKept, deleteMadeFiles } from '@/features/capture/native';
import { useMessages } from '@/features/messages/store';
import { clearHelperPhones } from '@/features/family/helperPhoneStore';
import { clearUnshared } from '@/features/family/unsharedInvite';
import { useFeedback } from '@/features/feedback/model';
import { useInbox } from '@/features/inbox/store';
import { useForwarding } from '@/features/forwarding/model';
import { usePlan } from '@/features/plans/model';
import { forgetKey, loadKey } from '@/features/private/key';
import { openLocked } from '@/features/private/model';
import { nativeNotifications, notificationsSupported } from '@/notifications/native';
import { cancelAll } from '@/notifications/scheduler';
import { usePrefs } from '@/prefs/store';
import { useSnoozes } from '@/reminders/snoozes';

/**
 * Removes everything on this phone that belongs to the account. A bill that isn't backed up stays in
 * the app's private storage: it is the only copy, and only its own document leads to it
 * (documentsFor). Deleting the account removes them all (deleteKeptFiles).
 */
export async function wipePhone(db: Db): Promise<void> {
  // The account's reminders leave the phone with its data
  if (notificationsSupported) await cancelAll(db, nativeNotifications).catch(() => undefined);
  useSnoozes.getState().clear();
  useForwarding.getState().clear();
  usePlan.getState().clear();
  useInbox.getState().clear();
  useFeedback.getState().clear();
  useAi.setState({ status: null });
  useAsk.setState({ status: null });
  useLetters.setState({ status: null });
  useMessages.setState({ status: null });
  useBackup.getState().clear();
  clearUnshared();
  clearHelperPhones();
  for (const { doc } of listFiles(db))
    if (doc.upload_state === 'uploaded') deleteKept(keptName(doc));
  deleteMadeFiles();
  clearLocalData(db);
  // The key to extra-private things goes too: the next sign-in here needs the recovery code
  await forgetKey(usePrefs.getState().accountId);
  usePrefs.getState().resetAccount();
}

/** Call before showing anything to a signed-in user: another account's data is cleared first */
export async function claimPhone(db: Db, userId: string): Promise<void> {
  const { accountId, setAccountId } = usePrefs.getState();
  if (accountId !== userId) {
    if (accountId) await wipePhone(db);
    setAccountId(userId);
  }
  // The key to extra-private things, if this phone has it; then what arrived before it, opened
  await loadKey(userId);
  openLocked(db);
}
