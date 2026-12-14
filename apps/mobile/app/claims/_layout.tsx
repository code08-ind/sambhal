import { Redirect, Stack } from 'expo-router';
import { useSession } from '@/auth/session';
import { useSyncRunner } from '@/sync/runner';

/** Claim status screens. Signed-in only. */
export default function ClaimsLayout() {
  const { session, ready } = useSession();
  useSyncRunner();
  if (ready && !session) return <Redirect href="/welcome" />;
  return (
    <Stack
      screenOptions={{ headerShown: false, contentStyle: { backgroundColor: 'transparent' } }}
    />
  );
}
