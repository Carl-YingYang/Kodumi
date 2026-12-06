import { Tabs } from 'expo-router';

import { NeoTabBar } from "@/components/navigation/NeoTabBar";

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{ headerShown: false }}
      tabBar={(props) => <NeoTabBar {...props} />}
    >
      <Tabs.Screen name="home" />
      <Tabs.Screen name="courses" />
      <Tabs.Screen name="gamemaster" />
      <Tabs.Screen name="progress" />
      <Tabs.Screen name="companions" />
    </Tabs>
  );
}
