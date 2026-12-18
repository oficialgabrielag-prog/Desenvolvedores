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
          height: 78,
          paddingTop: 9,
          paddingBottom: 9,
          borderTopColor: theme.colors.border,
          backgroundColor: 'white',
          elevation: 10,
        },
        tabBarLabelStyle: { fontSize: 10, fontWeight: '800', marginTop: 1 },
        tabBarItemStyle: { flex: 1, minWidth: 0, paddingHorizontal: 0 },
        tabBarIconStyle: { marginTop: 0 },
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Início', tabBarIcon: ({ color, size }) => <Ionicons name="home-outline" color={String(color)} size={27} /> }} />
      <Tabs.Screen name="feed" options={{ title: 'Feed', tabBarIcon: ({ color }) => <Ionicons name="heart-outline" color={String(color)} size={27} /> }} />
      <Tabs.Screen name="messages" options={{ title: 'Mensagens', tabBarIcon: ({ color }) => <Ionicons name="chatbubbles-outline" color={String(color)} size={27} /> }} />
      <Tabs.Screen name="services" options={{ title: 'Serviços', tabBarIcon: ({ color, size }) => <Ionicons name="search-outline" color={String(color)} size={27} /> }} />
      <Tabs.Screen name="professionals" options={{ title: 'Equipa', tabBarIcon: ({ color, size }) => <Ionicons name="people-outline" color={String(color)} size={27} /> }} />
      <Tabs.Screen name="appointments" options={{ title: 'Agenda', tabBarIcon: ({ color, size }) => <Ionicons name="calendar-outline" color={String(color)} size={27} /> }} />
      <Tabs.Screen name="ai" options={{ title: 'IA', tabBarIcon: ({ color, size }) => <Ionicons name="chatbubble-ellipses-outline" color={String(color)} size={27} /> }} />
      <Tabs.Screen name="profile" options={{ title: 'Perfil', tabBarIcon: ({ color, size }) => <Ionicons name="person-outline" color={String(color)} size={27} /> }} />
      <Tabs.Screen name="health-passport" options={{ tabBarButton: () => null }} />
      <Tabs.Screen name="emergency-settings" options={{ tabBarButton: () => null }} />
      <Tabs.Screen name="provider-appointments" options={{ tabBarButton: () => null }} />
      <Tabs.Screen name="admin" options={{ tabBarButton: () => null }} />
      <Tabs.Screen name="plans" options={{ tabBarButton: () => null }} />
      <Tabs.Screen name="people" options={{ tabBarButton: () => null }} />
      <Tabs.Screen name="notifications" options={{ tabBarButton: () => null }} />
    </Tabs>
  );
}
