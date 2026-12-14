import { Redirect, router, Tabs } from 'expo-router';
import { useSession } from '@/auth/session';
import { useSyncRunner } from '@/sync/runner';
import { TabBar, type TabBarProps } from '@/ui';

export default function TabsLayout() {
  const { session, ready } = useSession();
  useSyncRunner();
  if (ready && !session) return <Redirect href="/welcome" />;

  return (
    <Tabs
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: 'transparent' } }}
      // The Add sheet (scan, upload, type it in) comes in MVP step 3; until then + types it in
      tabBar={(props) => (
        <TabBar {...(props as unknown as TabBarProps)} onAdd={() => router.push('/items/new')} />
      )}
    >
      <Tabs.Screen name="home" />
      <Tabs.Screen name="items" />
      <Tabs.Screen name="calendar" />
      <Tabs.Screen name="family" />
    </Tabs>
  );
}
