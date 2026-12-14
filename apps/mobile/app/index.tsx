import { Redirect } from 'expo-router';
import { useSession } from '@/auth/session';
import { usePrefs } from '@/prefs/store';

/** Start: Launch on a new install, Welcome when signed out; onboarding if a new account left it half-way; otherwise Home */
export default function Start() {
  const { session, ready } = useSession();
  const setupDone = usePrefs((s) => s.setupDone);
  const onboarded = usePrefs((s) => s.onboarded);
  if (!ready) return null; // reading the saved session takes a moment
  if (!session) return <Redirect href={onboarded ? '/welcome' : '/launch'} />;
  return <Redirect href={setupDone ? '/home' : '/onboarding/mode'} />;
}
