import { useEffect } from 'react';
import { Platform } from 'react-native';
import { Stack, router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { supabase } from '@/lib/supabase';
import { theme } from '@/constants/theme';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

async function registerPushDevice(userId: string) {
  if (!supabase || (Platform.OS !== 'android' && Platform.OS !== 'ios')) return;
  try {
    const { data: preferences } = await supabase
      .from('notification_preferences')
      .select('appointment_updates,health_reminders,product_updates')
      .eq('user_id', userId)
      .maybeSingle();

    const enabled = !preferences ||
      preferences.appointment_updates ||
      preferences.health_reminders ||
      preferences.product_updates;
    if (!enabled) return;

    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', {
        name: 'Notificações MEDLINK',
        importance: Notifications.AndroidImportance.HIGH,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#145DA0',
      });
    }

    const permission = await Notifications.getPermissionsAsync();
    let status = permission.status;
    if (status !== 'granted') {
      const requested = await Notifications.requestPermissionsAsync();
      status = requested.status;
    }
    if (status !== 'granted') return;

    const projectId =
      Constants.expoConfig?.extra?.eas?.projectId ??
      Constants.easConfig?.projectId;
    if (!projectId) {
      console.warn('MEDLINK push: EAS projectId is missing from the app configuration.');
      return;
    }

    const token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
    const { error } = await supabase.from('device_push_tokens').upsert(
      {
        user_id: userId,
        expo_push_token: token,
        device_platform: Platform.OS,
      },
      { onConflict: 'expo_push_token' },
    );
    if (error) console.warn('MEDLINK push token registration failed:', error.message);
  } catch (error) {
    console.warn('MEDLINK push registration unavailable:', error);
  }
}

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