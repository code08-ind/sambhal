import i18n from '@/lib/i18n';
import { resetTo } from '@/lib/nav';
import { supabase } from '@/lib/supabase';
import { toast } from '@/ui';
import { useSession } from './session';

/** Being deleted (blocked until it is erased), or erased. A login that is only signed out has its own error. */
const ENDED = new Set(['user_banned', 'user_not_found']);

let asking = false;

/**
 * The server refused this phone's login, though it hasn't run out: the account was deleted on the website, or
 * signed out everywhere. Asks the auth server, and if so leaves the app at once instead of when the login
 * runs out, up to an hour later. What isn't backed up stays on the phone, for when they sign in again.
 */
export async function leaveIfEnded(): Promise<void> {
  if (asking || !useSession.getState().session) return;
  asking = true;
  try {
    // No answer (offline) changes nothing
    const { error } = await supabase.auth.getUser();
    if (!error || !(error.name === 'AuthSessionMissingError' || ENDED.has(error.code ?? '')))
      return;
    // First: Settings without a login is another screen, seen for as long as signing out takes
    resetTo('/welcome');
    await supabase.auth.signOut({ scope: 'local' });
    toast({ message: i18n.t('auth.ended') });
  } finally {
    asking = false;
  }
}
