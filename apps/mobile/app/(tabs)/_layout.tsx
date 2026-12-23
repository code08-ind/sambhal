import { Redirect, router, Tabs } from 'expo-router';
import { useEffect } from 'react';
import { BackupHost } from '@/features/backup/BackupHost';
import { useAddSheet } from '@/features/capture/actions';
import { takeInvite } from '@/features/family/pendingInvite';
import { useSession } from '@/auth/session';
import { useSyncRunner } from '@/sync/runner';
import { TabBar, type TabEvents, TabIn } from '@/ui';

export default function TabsLayout() {
  const { session, ready } = useSession();
  useSyncRunner();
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
        // Not the navigator's own `animation`: a screen opened while it plays leaves the tab part-way
        screenOptions={{ headerShown: false }}
        screenLayout={({ children, navigation }) => (
          <TabIn navigation={navigation as unknown as TabEvents}>{children}</TabIn>
        )}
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
