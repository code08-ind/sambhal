import { Redirect, Stack } from 'expo-router';
import { useSession } from '@/auth/session';
import { useSyncRunner } from '@/sync/runner';

/** Choose mode → What do you own → Allow notifications, for a newly created account. No tab bar. */
export default function OnboardingLayout() {
  const { session, ready } = useSession();
  useSyncRunner(); // so the new profile arrives while the user picks
  if (ready && !session) return <Redirect href="/welcome" />;
  return (
    <Stack
      screenOptions={{ headerShown: false, contentStyle: { backgroundColor: 'transparent' } }}
    />
  );
}
