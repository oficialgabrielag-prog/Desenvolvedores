import { useEffect } from 'react';
import { registerGlobals } from '@livekit/react-native';
import { Stack, router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as Notifications from 'expo-notifications';
import { supabase } from '@/lib/supabase';
import { theme } from '@/constants/theme';
import { registerPushDevice } from '@/lib/push';

registerGlobals();

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});


export default function RootLayout() {
  useEffect(() => {
    if (!supabase) return;

    let mounted = true;
    const syncSession = (userId?: string) => {
      if (mounted && userId) void registerPushDevice(userId);
    };

    supabase.auth.getSession().then(({ data }) => {
      syncSession(data.session?.user.id);
    });

    const { data: authListener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.user) {
        Promise.resolve().then(() => syncSession(session.user.id));
      }
    });

    const responseListener = Notifications.addNotificationResponseReceivedListener(response => {
      const target = response.notification.request.content.data?.url;
      if (typeof target === 'string' && target.startsWith('/(tabs)/')) {
        router.push(target as never);
      }
    });

    const lastResponse = Notifications.getLastNotificationResponse();
    const initialTarget = lastResponse?.notification.request.content.data?.url;
    if (typeof initialTarget === 'string' && initialTarget.startsWith('/(tabs)/')) {
      router.push(initialTarget as never);
      Notifications.clearLastNotificationResponse();
    }

    return () => {
      mounted = false;
      authListener.subscription.unsubscribe();
      responseListener.remove();
    };
  }, []);

  return (
    <>
      <StatusBar style="dark" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: theme.colors.background } }} />
    </>
  );
}