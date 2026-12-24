import { showGreeting } from '@/features/welcome/Greeting';
import i18n from '@/lib/i18n';
import { resetTo } from '@/lib/nav';
import { track } from '@/lib/track';
import { requestProfilePush } from '@/prefs/profile';
import { usePrefs } from '@/prefs/store';
import { syncNow } from '@/sync/runner';

/** End of onboarding: remember it, save the choices to the profile, and open Home */
export function finishSetup(): void {
  usePrefs.getState().setSetupDone(true);
  requestProfilePush();
  const { uiMode, ownedTypes } = usePrefs.getState();
  track('onboarding_completed', {
    language: i18n.language,
    mode: uiMode,
    item_types_count: ownedTypes.length,
  });
  showGreeting();
  void syncNow();
  resetTo('/home');
}
