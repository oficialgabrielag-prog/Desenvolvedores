import { Platform } from 'react-native';
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { supabase } from '@/lib/supabase';

export type PushRegistrationResult =
  | { ok: true; token: string }
  | {
      ok: false;
      reason: 'unsupported' | 'preferences_disabled' | 'permission' | 'missing_project_id' | 'token_error' | 'database_error';
      message: string;
    };

export async function registerPushDevice(
  userId: string,
  options: { force?: boolean } = {},
): Promise<PushRegistrationResult> {
  const client = supabase;
  if (!client || (Platform.OS !== 'android' && Platform.OS !== 'ios')) {
    return { ok: false, reason: 'unsupported', message: 'Este dispositivo não suporta o registo push.' };
  }

  try {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', {
        name: 'Notificações MEDLINK',
        importance: Notifications.AndroidImportance.HIGH,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#145DA0',
      });
    }

    if (!options.force) {
      const { data: preferences, error: preferencesError } = await client
        .from('notification_preferences')
        .select('appointment_updates,health_reminders,product_updates,chat_updates,feed_updates')
        .eq('user_id', userId)
        .maybeSingle();

      if (preferencesError) {
        console.warn('[MEDLINK push] não foi possível ler preferências:', preferencesError.message);
      }

      const enabled = !preferences ||
        preferences.appointment_updates ||
        preferences.health_reminders ||
        preferences.product_updates ||
        preferences.chat_updates ||
        preferences.feed_updates;
      if (!enabled) {
        return {
          ok: false,
          reason: 'preferences_disabled',
          message: 'Todas as categorias de notificações estão desactivadas.',
        };
      }
    }

    const permission = await Notifications.getPermissionsAsync();
    if (!permission.granted && permission.status !== 'granted') {
      return {
        ok: false,
        reason: 'permission',
        message: 'A autorização de notificações ainda não foi concedida.',
      };
    }

    const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
    if (!projectId) {
      return {
        ok: false,
        reason: 'missing_project_id',
        message: 'O identificador do projecto EAS não está configurado nesta aplicação.',
      };
    }

    let token: string;
    try {
      token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error('[MEDLINK push] não foi possível obter Expo Push Token:', message);
      return {
        ok: false,
        reason: 'token_error',
        message,
      };
    }

    const { error } = await client.from('device_push_tokens').upsert(
      {
        user_id: userId,
        expo_push_token: token,
        device_platform: Platform.OS,
        last_seen_at: new Date().toISOString(),
      },
      { onConflict: 'expo_push_token' },
    );

    if (error) {
      console.error('[MEDLINK push] falha ao guardar token:', {
        code: error.code,
        message: error.message,
        details: error.details,
        hint: error.hint,
      });
      return {
        ok: false,
        reason: 'database_error',
        message: error.message,
      };
    }

    console.info('[MEDLINK push] token Expo registado para o dispositivo.');
    return { ok: true, token };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error('[MEDLINK push] registo falhou:', message);
    return { ok: false, reason: 'token_error', message };
  }
}
