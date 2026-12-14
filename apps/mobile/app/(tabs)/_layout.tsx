import { Redirect, Tabs } from 'expo-router';
import { useAddSheet } from '@/features/capture/actions';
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
      tabBar={(props) => (
        <TabBar
          {...(props as unknown as TabBarProps)}
          onAdd={() => useAddSheet.getState().show()}
        />
      )}
    >
      <Tabs.Screen name="home" />
      <Tabs.Screen name="items" />
      <Tabs.Screen name="calendar" />
      <Tabs.Screen name="family" />
    </Tabs>
  );
}
