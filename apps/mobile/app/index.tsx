import { Redirect } from 'expo-router';
import { useSession } from '@/auth/session';
import { usePrefs } from '@/prefs/store';
import { LoadingScreen } from '@/ui';

/** Start: Welcome when signed out; onboarding if a new account left it half-way; otherwise Home */
export default function Start() {
  const { session, ready } = useSession();
  const setupDone = usePrefs((s) => s.setupDone);
  if (!ready) return <LoadingScreen />; // reading the saved session takes a moment
  if (!session) return <Redirect href="/welcome" />;
  return <Redirect href={setupDone ? '/home' : '/onboarding/name'} />;
}
