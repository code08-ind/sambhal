import { Redirect } from 'expo-router';
import { usePrefs } from '@/prefs/store';

/** Start: Welcome the first time, then Home. Sign-in will slot in between (MVP step 1). */
export default function Start() {
  const onboarded = usePrefs((s) => s.onboarded);
  return <Redirect href={onboarded ? '/home' : '/welcome'} />;
}
