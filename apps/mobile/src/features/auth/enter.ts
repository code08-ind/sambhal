import { recordSignUpNotice } from '@/features/settings/account';
import { showGreeting } from '@/features/welcome/Greeting';
import { resetTo } from '@/lib/nav';
import { usePrefs } from '@/prefs/store';

/** Into the app after signing in, by whichever way */
export function enter(isNew: boolean): void {
  const prefs = usePrefs.getState();
  if (isNew) {
    // Proof of the notice they agreed to; never in the way of getting in
    void recordSignUpNotice();
    // New account: set it up (Choose mode, What do you own, Allow notifications)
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
