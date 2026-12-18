import { Redirect, Stack } from 'expo-router';
import { useSession } from '@/auth/session';
import { useSyncRunner } from '@/sync/runner';

/** Family screens outside the tab: a member, and what they added. Signed-in only. */
export default function FamilyLayout() {
  const { session, ready } = useSession();
  useSyncRunner();
  if (ready && !session) return <Redirect href="/welcome" />;
  return <Stack screenOptions={{ headerShown: false }} />;
}
