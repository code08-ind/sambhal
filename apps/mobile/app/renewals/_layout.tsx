import { Redirect, Stack } from 'expo-router';
import { useSession } from '@/auth/session';
import { useSyncRunner } from '@/sync/runner';

/** Renewals: list, add, detail, edit. Signed-in only. */
export default function RenewalsLayout() {
  const { session, ready } = useSession();
  useSyncRunner();
  if (ready && !session) return <Redirect href="/welcome" />;
  return (
    <Stack
      screenOptions={{ headerShown: false, contentStyle: { backgroundColor: 'transparent' } }}
    />
  );
}
