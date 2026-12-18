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
        tabBarLabelStyle: { fontSize: 10, fontWeight: '700' },
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Início', tabBarIcon: ({ color, size }) => <Ionicons name="home" color={String(color)} size={size} /> }} />
      <Tabs.Screen name="services" options={{ title: 'Serviços', tabBarIcon: ({ color, size }) => <Ionicons name="search" color={String(color)} size={size} /> }} />
      <Tabs.Screen name="professionals" options={{ title: 'Profissionais', tabBarIcon: ({ color, size }) => <Ionicons name="people" color={String(color)} size={size} /> }} />
      <Tabs.Screen name="appointments" options={{ title: 'Consultas', tabBarIcon: ({ color, size }) => <Ionicons name="calendar" color={String(color)} size={size} /> }} />
      <Tabs.Screen name="ai" options={{ title: 'IA', tabBarIcon: ({ color, size }) => <Ionicons name="chatbubble-ellipses" color={String(color)} size={size} /> }} />
      <Tabs.Screen name="profile" options={{ title: 'Perfil', tabBarIcon: ({ color, size }) => <Ionicons name="person-circle" color={String(color)} size={size} /> }} />
      <Tabs.Screen name="health-passport" options={{ href: null }} />
      <Tabs.Screen name="emergency-settings" options={{ href: null }} />
      <Tabs.Screen name="provider-appointments" options={{ href: null }} />
      <Tabs.Screen name="admin" options={{ tabBarButton: () => null }} />
    </Tabs>
  );
}
