import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';

import type { IconName } from '@/components/ui';
import { useFriends } from '@/lib/friends';
import { colors, fonts } from '@/lib/theme';

const tab = (title: string, icon: string) => ({
  title,
  tabBarIcon: ({ color, focused }: { color: any; focused: boolean }) => (
    <Ionicons name={(focused ? icon : `${icon}-outline`) as IconName} size={25} color={color} />
  ),
});

export default function TabLayout() {
  const requests = useFriends().overview.incomingRequests.length;

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarHideOnKeyboard: true,
        tabBarActiveTintColor: colors.text,
        tabBarInactiveTintColor: colors.textSecondary,
        tabBarStyle: { backgroundColor: colors.canvas, borderTopColor: colors.border },
        tabBarLabelStyle: { fontFamily: fonts.sans, fontSize: 11 },
        sceneStyle: { backgroundColor: colors.canvas },
      }}
    >
      <Tabs.Screen name="index" options={tab('Home', 'home')} />
      <Tabs.Screen name="cabinet" options={tab('Cabinet', 'albums')} />
      <Tabs.Screen name="discover" options={tab('Discover', 'compass')} />
      <Tabs.Screen name="add" options={tab('Add', 'add-circle')} />
      <Tabs.Screen
        name="profile"
        options={{
          ...tab('Profile', 'person-circle'),
          tabBarBadge: requests || undefined,
          tabBarBadgeStyle: { backgroundColor: colors.accent, color: '#fff' },
        }}
      />
    </Tabs>
  );
}
