import { Platform } from 'react-native';
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { supabase } from '@/lib/supabase';

export async function registerPushDevice(userId: string) {
  const client = supabase;
  if (!client || (Platform.OS !== 'android' && Platform.OS !== 'ios')) return;
  try {
    // Keep the channel creation before asking permission or requesting a token.
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', {
        name: 'Notificações MEDLINK',
        importance: Notifications.AndroidImportance.HIGH,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#145DA0',
      });
    }

    const { data: preferences } = await client
      .from('notification_preferences')
      .select('appointment_updates,health_reminders,product_updates,chat_updates,feed_updates')
      .eq('user_id', userId)
      .maybeSingle();

    const enabled = !preferences ||
      preferences.appointment_updates ||
      preferences.health_reminders ||
      preferences.product_updates ||
      preferences.chat_updates ||
      preferences.feed_updates;
    if (!enabled) return;

    const permission = await Notifications.getPermissionsAsync();
    if (!permission.granted && permission.status !== 'granted') {
      console.info('[MEDLINK push] permissão ainda não concedida; aguarda autorização do utilizador.');
      return;
    }

    const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
    if (!projectId) {
      console.warn('MEDLINK push: EAS projectId is missing from the app configuration.');
      return;
    }

    // Expo Push Token is intentionally retained: device_push_tokens and the
    // existing send-medlink-push Edge Function validate and deliver this format.
    const token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
    const { error } = await client.from('device_push_tokens').upsert(
      { user_id: userId, expo_push_token: token, device_platform: Platform.OS, last_seen_at: new Date().toISOString() },
      { onConflict: 'expo_push_token' },
    );
    if (error) console.warn('MEDLINK push token registration failed:', error.message);
  } catch (error) {
    console.warn('MEDLINK push registration unavailable:', error);
  }
}
