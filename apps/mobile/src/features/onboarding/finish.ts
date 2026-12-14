import { resetTo } from '@/lib/nav';
import { requestProfilePush } from '@/prefs/profile';
import { usePrefs } from '@/prefs/store';
import { syncNow } from '@/sync/runner';

/** End of onboarding: remember it, save the choices to the profile, and open Home */
export function finishSetup(): void {
  usePrefs.getState().setSetupDone(true);
  requestProfilePush();
  void syncNow();
  resetTo('/home');
}
