import { loadConsents, recordSignUpNotice } from '@/features/settings/account';
import { showGreeting } from '@/features/welcome/Greeting';
import { resetTo } from '@/lib/nav';
import { supabase } from '@/lib/supabase';
import { usePrefs } from '@/prefs/store';

/** Nobody waits longer than this for the answer: then the way they came in decides */
const ASK_MS = 5000;

/**
 * Whether the account was set up before, on any phone: What do you own is saved at the end of it. Accounts
 * from before that was always saved: they have a name of their own. Null when the server can't say.
 */
async function wasSetUp(): Promise<boolean | null> {
  const ask = async () => {
    const { data: who } = await supabase.auth.getUser();
    if (!who.user) return null;
    const { data } = await supabase
      .from('profiles')
      .select('display_name, reminder_defaults')
      .eq('id', who.user.id)
      .maybeSingle();
    if (!data) return null;
    const { display_name, reminder_defaults } = data as {
      display_name: string;
      reminder_defaults: Record<string, unknown> | null;
    };
    if (reminder_defaults && 'owned_types' in reminder_defaults) return true;
    // What the server names a new account (handle_new_user)
    const meta: unknown = who.user.user_metadata?.['name'];
    const given = [meta, who.user.email?.split('@')[0], 'Me'];
    return !given.includes(display_name);
  };
  return Promise.race([
    ask().catch(() => null),
    new Promise<null>((r) => setTimeout(() => r(null), ASK_MS)),
  ]);
}

/**
 * Into the app after signing in, by whichever way. `made`: the account was made just now. Whether it still
 * has to be set up is the account's own matter, not the button's: an account that was set up goes straight
 * to Home on any phone, and one left half-way is set up first.
 */
export async function enter(made: boolean): Promise<void> {
  // Proof of the notice they agreed to; never in the way of getting in
  if (made) void recordSignUpNotice();
  // Signing out forgot what they had agreed to: without this it is all off until Privacy is opened
  else void loadConsents().catch(() => undefined);
  const setUp = (await wasSetUp()) ?? !made;
  const prefs = usePrefs.getState();
  if (!setUp) {
    // Set it up (Your name, Choose mode, What do you own, Allow notifications)
    prefs.setSetupDone(false);
    resetTo('/onboarding/name');
  } else {
    // Returning: take mode and theme from the account once its profile has synced
    prefs.setSetupDone(true);
    prefs.setProfileSync('pull');
    showGreeting();
    resetTo('/home');
  }
}
