import type { Db } from '@/db/types';
import { supabase } from '@/lib/supabase';
import { forgetPhone } from '@/notifications/push';
import { wipePhone } from './account';

/**
 * Signs out on this phone and removes the local copy of the user's data (it stays in their account).
 * Local scope: other phones stay signed in.
 */
export async function signOut(db: Db): Promise<void> {
  await forgetPhone().catch(() => undefined);
  await supabase.auth.signOut({ scope: 'local' });
  await wipePhone(db);
}
