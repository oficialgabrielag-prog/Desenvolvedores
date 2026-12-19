import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { theme } from '@/constants/theme';
import { Text, View, type ColorValue } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { ComponentProps } from 'react';

type TabIconName = ComponentProps<typeof Ionicons>['name'];
const tabIcon = (name: TabIconName) => ({ color, focused }: { color: ColorValue; focused: boolean; size: number }) => (
  <View style={{ alignItems: 'center', justifyContent: 'center', width: '100%' }}>
    <Ionicons name={name} color={String(color)} size={24} />
    <View style={{ height: 3, width: 20, borderRadius: 2, marginTop: 2, backgroundColor: focused ? theme.colors.blue : 'transparent' }} />
  </View>
);

const tabLabel = (label: string) => ({ color }: { focused: boolean; color: ColorValue }) => (
  <Text numberOfLines={1} allowFontScaling={false} style={{ color, fontSize: 11, fontWeight: '700', textAlign: 'center', includeFontPadding: false, flexShrink: 1 }}>{label}</Text>
);

// Keep secondary screens navigable without adding buttons to the main tab bar.
// Do not use href:null: Expo Router 58 redirects focused hidden tabs to the initial tab.
const hiddenTabButton = () => null;

export default function TabsLayout() {
  const insets = useSafeAreaInsets();
  const bottomInset = Math.max(insets.bottom, 0);
  return (
    <Tabs
      backBehavior="history"
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: theme.colors.blue,
        tabBarInactiveTintColor: '#91A0B1',
        tabBarStyle: {
          height: 64 + bottomInset,
          paddingTop: 4,
          paddingBottom: bottomInset,
          borderTopColor: theme.colors.border,
          backgroundColor: 'white',
          elevation: 10,
        },
        tabBarItemStyle: { flex: 1, minWidth: 0, minHeight: 48, paddingHorizontal: 1, alignItems: 'center', justifyContent: 'center' },
        tabBarLabelStyle: { marginTop: 1 },
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Início', tabBarIcon: tabIcon('home-outline'), tabBarLabel: tabLabel('Início') }} />
      <Tabs.Screen name="feed" options={{ title: 'Feed', tabBarIcon: tabIcon('heart-outline'), tabBarLabel: tabLabel('Feed') }} />
      <Tabs.Screen name="messages" options={{ title: 'Mensagens', tabBarIcon: tabIcon('chatbubbles-outline'), tabBarLabel: tabLabel('Mensagens') }} />
      <Tabs.Screen name="ai" options={{ title: 'IA', tabBarIcon: tabIcon('chatbubble-ellipses-outline'), tabBarLabel: tabLabel('IA') }} />
      <Tabs.Screen name="profile" options={{ title: 'Perfil', tabBarIcon: tabIcon('person-outline'), tabBarLabel: tabLabel('Perfil') }} />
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
