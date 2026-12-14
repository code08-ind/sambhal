import { Redirect, Stack } from 'expo-router';
import { useSession } from '@/auth/session';
import { useSyncRunner } from '@/sync/runner';

/** Item screens outside the tabs: add, detail, edit, coverage. Signed-in only. */
export default function ItemsLayout() {
  const { session, ready } = useSession();
  useSyncRunner();
  if (ready && !session) return <Redirect href="/welcome" />;
  return (
    <Stack
      screenOptions={{ headerShown: false, contentStyle: { backgroundColor: 'transparent' } }}
    />
  );
}
