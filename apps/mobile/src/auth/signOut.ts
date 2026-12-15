import { clearLocalData } from '@/db/reset';
import type { Db } from '@/db/types';
import { useForwarding } from '@/features/forwarding/model';
import { supabase } from '@/lib/supabase';
import { nativeNotifications, notificationsSupported } from '@/notifications/native';
import { cancelAll } from '@/notifications/scheduler';
import { usePrefs } from '@/prefs/store';
import { useSnoozes } from '@/reminders/snoozes';

/**
 * Signs out on this phone and removes the local copy of the user's data (it stays in their account).
 * Local scope: other phones stay signed in.
 */
export async function signOut(db: Db): Promise<void> {
  await supabase.auth.signOut({ scope: 'local' });
  // The account's reminders leave the phone with its data
  if (notificationsSupported) await cancelAll(db, nativeNotifications).catch(() => undefined);
  useSnoozes.getState().clear();
  useForwarding.getState().clear();
  clearLocalData(db);
  usePrefs.getState().resetAccount();
}
