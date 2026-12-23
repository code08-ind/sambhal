import { Redirect, router, Tabs } from 'expo-router';
import { useEffect } from 'react';
import { useReducedMotion } from 'react-native-reanimated';
import { BackupHost } from '@/features/backup/BackupHost';
import { useAddSheet } from '@/features/capture/actions';
import { takeInvite } from '@/features/family/pendingInvite';
import { useSession } from '@/auth/session';
import { useSyncRunner } from '@/sync/runner';
import { TabBar } from '@/ui';

export default function TabsLayout() {
  const { session, ready } = useSession();
  useSyncRunner();
  const still = useReducedMotion();
  const signedIn = session !== null;
  useEffect(() => {
    // An invite opened before there was an account
    const code = signedIn ? takeInvite() : null;
    if (code) router.push({ pathname: '/j/[code]', params: { code } });
  }, [signedIn]);
  if (ready && !session) return <Redirect href="/welcome" />;

  return (
    <>
      <Tabs
        screenOptions={{ headerShown: false, animation: still ? 'none' : 'shift' }}
        tabBar={(props) => <TabBar {...props} onAdd={() => useAddSheet.getState().show()} />}
      >
        <Tabs.Screen name="home" />
        <Tabs.Screen name="items" />
        <Tabs.Screen name="calendar" />
        <Tabs.Screen name="family" />
        <Tabs.Screen name="help" />
      </Tabs>
      <BackupHost />
    </>
  );
}
