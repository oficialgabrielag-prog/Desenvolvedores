import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { theme } from '@/constants/theme';
import { View, type ColorValue } from 'react-native';
import type { ComponentProps } from 'react';

type TabIconName = ComponentProps<typeof Ionicons>['name'];
const tabIcon = (name: TabIconName) => ({ color, focused }: { color: ColorValue; focused: boolean; size: number }) => (
  <View style={{ alignItems: 'center', justifyContent: 'center', minWidth: 26 }}>
    <Ionicons name={name} color={String(color)} size={23} />
    <View style={{ height: 3, width: 20, borderRadius: 2, marginTop: 2, backgroundColor: focused ? theme.colors.blue : 'transparent' }} />
  </View>
);

// Keep secondary screens navigable without adding buttons to the main tab bar.
// Do not use href:null here: Expo Router 58 redirects focused hidden tabs
// to the initial tab. A null tabBarButton hides only the button.
const hiddenTabButton = () => null;

export default function TabsLayout() {
  return (
    <Tabs
      backBehavior="history"
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: theme.colors.blue,
        tabBarInactiveTintColor: '#91A0B1',
        tabBarStyle: { height: 64, paddingTop: 5, paddingBottom: 5, borderTopColor: theme.colors.border, backgroundColor: 'white', elevation: 10 },
        tabBarLabelStyle: { fontSize: 10, fontWeight: '700', marginTop: 0 },
        tabBarItemStyle: { flex: 1, minWidth: 0, minHeight: 48, paddingHorizontal: 0 },
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Início', tabBarIcon: tabIcon('home-outline') }} />
      <Tabs.Screen name="feed" options={{ title: 'Feed', tabBarIcon: tabIcon('heart-outline') }} />
      <Tabs.Screen name="messages" options={{ title: 'Mensagens', tabBarIcon: tabIcon('chatbubbles-outline') }} />
      <Tabs.Screen name="ai" options={{ title: 'IA', tabBarIcon: tabIcon('chatbubble-ellipses-outline') }} />
      <Tabs.Screen name="profile" options={{ title: 'Perfil', tabBarIcon: tabIcon('person-outline') }} />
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
