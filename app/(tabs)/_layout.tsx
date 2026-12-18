import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { theme } from '@/constants/theme';

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: theme.colors.blue,
        tabBarInactiveTintColor: '#91A0B1',
        tabBarStyle: {
          height: 66,
          paddingTop: 8,
          paddingBottom: 8,
          borderTopColor: theme.colors.border,
          backgroundColor: 'white',
        },
        tabBarLabelStyle: { fontSize: 9, fontWeight: '700', marginTop: 1 },
        tabBarItemStyle: { minWidth: 0, paddingHorizontal: 0 },
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Início', tabBarIcon: ({ color, size }) => <Ionicons name="home-outline" color={String(color)} size={size} /> }} />
      <Tabs.Screen name="services" options={{ title: 'Serviços', tabBarIcon: ({ color, size }) => <Ionicons name="search-outline" color={String(color)} size={size} /> }} />
      <Tabs.Screen name="professionals" options={{ title: 'Equipa', tabBarIcon: ({ color, size }) => <Ionicons name="people-outline" color={String(color)} size={size} /> }} />
      <Tabs.Screen name="appointments" options={{ title: 'Agenda', tabBarIcon: ({ color, size }) => <Ionicons name="calendar-outline" color={String(color)} size={size} /> }} />
      <Tabs.Screen name="ai" options={{ title: 'IA', tabBarIcon: ({ color, size }) => <Ionicons name="chatbubble-ellipses-outline" color={String(color)} size={size} /> }} />
      <Tabs.Screen name="profile" options={{ title: 'Perfil', tabBarIcon: ({ color, size }) => <Ionicons name="person-outline" color={String(color)} size={size} /> }} />
      <Tabs.Screen name="health-passport" options={{ href: null }} />
      <Tabs.Screen name="emergency-settings" options={{ href: null }} />
      <Tabs.Screen name="provider-appointments" options={{ href: null }} />
      <Tabs.Screen name="admin" options={{ tabBarButton: () => null }} />
    </Tabs>
  );
}
