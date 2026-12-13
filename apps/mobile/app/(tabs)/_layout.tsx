import { Tabs } from 'expo-router';
import { TabBar, type TabBarProps } from '@/ui';

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: 'transparent' } }}
      tabBar={(props) => <TabBar {...(props as unknown as TabBarProps)} />}
    >
      <Tabs.Screen name="home" />
      <Tabs.Screen name="items" />
      <Tabs.Screen name="calendar" />
      <Tabs.Screen name="family" />
    </Tabs>
  );
}
