import { Tabs } from 'expo-router/js-tabs';
import { Ionicons } from '@expo/vector-icons';
import { theme } from '@/constants/theme';
import type { ComponentProps } from 'react';
import type { ColorValue } from 'react-native';
import { MedlinkTabBar } from '@/components/MedlinkTabBar';

type TabIconName = ComponentProps<typeof Ionicons>['name'];

const tabIcon = (name: TabIconName) => ({
  color,
  size,
}: {
  color: ColorValue;
  focused: boolean;
  size: number;
}) => <Ionicons name={name} color={String(color ?? theme.colors.blue)} size={size} />;

// Keep secondary screens navigable without adding buttons to the main tab bar.
const hiddenTabButton = () => null;

export default function TabsLayout() {
  return (
    <Tabs
      backBehavior="history"
      tabBar={props => <MedlinkTabBar {...props} />}
      screenOptions={{ headerShown: false }}
    >
      <Tabs.Screen name="index" options={{ title: 'Início', tabBarLabel: 'Início', tabBarIcon: tabIcon('home-outline') }} />
      <Tabs.Screen name="feed" options={{ title: 'Feed', tabBarLabel: 'Feed', tabBarIcon: tabIcon('heart-outline') }} />
      <Tabs.Screen name="messages" options={{ title: 'Mensagens', tabBarLabel: 'Mensagens', tabBarIcon: tabIcon('chatbubbles-outline') }} />
      <Tabs.Screen name="ai" options={{ title: 'IA', tabBarLabel: 'IA', tabBarIcon: tabIcon('chatbubble-ellipses-outline') }} />
      <Tabs.Screen name="profile" options={{ title: 'Perfil', tabBarLabel: 'Perfil', tabBarIcon: tabIcon('person-outline') }} />
      <Tabs.Screen name="more" options={{ tabBarButton: hiddenTabButton }} />
      <Tabs.Screen name="services" options={{ tabBarButton: hiddenTabButton }} />
      <Tabs.Screen name="professionals" options={{ tabBarButton: hiddenTabButton }} />
      <Tabs.Screen name="appointments" options={{ tabBarButton: hiddenTabButton }} />
      <Tabs.Screen name="health-passport" options={{ tabBarButton: hiddenTabButton }} />
      <Tabs.Screen name="emergency-settings" options={{ tabBarButton: hiddenTabButton }} />
      <Tabs.Screen name="provider-appointments" options={{ tabBarButton: hiddenTabButton }} />
      <Tabs.Screen name="admin" options={{ tabBarButton: hiddenTabButton }} />
      <Tabs.Screen name="plans" options={{ tabBarButton: hiddenTabButton }} />
      <Tabs.Screen name="people" options={{ tabBarButton: hiddenTabButton }} />
      <Tabs.Screen name="notifications" options={{ tabBarButton: hiddenTabButton }} />
    </Tabs>
  );
}
