import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { theme } from '@/constants/theme';

export default function TabsLayout() {
  return (
    <Tabs screenOptions={{
      headerShown: false,
      tabBarActiveTintColor: theme.colors.blue,
      tabBarInactiveTintColor: '#91A0B1',
      tabBarStyle: { height: 64, paddingTop: 5, paddingBottom: 5, borderTopColor: theme.colors.border, backgroundColor: 'white', elevation: 10 },
      tabBarLabelStyle: { fontSize: 10, fontWeight: '700', marginTop: 0 },
      tabBarItemStyle: { flex: 1, minWidth: 0, minHeight: 48, paddingHorizontal: 0 },
    }}>
      <Tabs.Screen name="index" options={{ title: 'Início', tabBarIcon: ({ color }) => <Ionicons name="home-outline" color={String(color)} size={23} /> }} />
      <Tabs.Screen name="feed" options={{ title: 'Feed', tabBarIcon: ({ color }) => <Ionicons name="heart-outline" color={String(color)} size={23} /> }} />
      <Tabs.Screen name="messages" options={{ title: 'Mensagens', tabBarIcon: ({ color }) => <Ionicons name="chatbubbles-outline" color={String(color)} size={23} /> }} />
      <Tabs.Screen name="ai" options={{ title: 'IA', tabBarIcon: ({ color }) => <Ionicons name="chatbubble-ellipses-outline" color={String(color)} size={23} /> }} />
      <Tabs.Screen name="profile" options={{ title: 'Perfil', tabBarIcon: ({ color }) => <Ionicons name="person-outline" color={String(color)} size={23} /> }} />
      <Tabs.Screen name="more" options={{ href: null }} />
      <Tabs.Screen name="services" options={{ href: null }} />
      <Tabs.Screen name="professionals" options={{ href: null }} />
      <Tabs.Screen name="appointments" options={{ href: null }} />
      <Tabs.Screen name="health-passport" options={{ href: null }} />
      <Tabs.Screen name="emergency-settings" options={{ href: null }} />
      <Tabs.Screen name="provider-appointments" options={{ href: null }} />
      <Tabs.Screen name="admin" options={{ href: null }} />
      <Tabs.Screen name="plans" options={{ href: null }} />
      <Tabs.Screen name="people" options={{ href: null }} />
      <Tabs.Screen name="notifications" options={{ href: null }} />
    </Tabs>
  );
}
