import { PermissionsAndroid, Platform } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as Notifications from 'expo-notifications';

export type MedlinkPermission = 'microfone' | 'camara' | 'notificacoes';
export type MedlinkPermissionStatus = 'concedida' | 'negada' | 'bloqueada';

/** Centraliza os pedidos de permissões utilizados pelo MEDLINK. */
export async function ensurePermission(permission: MedlinkPermission): Promise<MedlinkPermissionStatus> {
  try {
    if (permission === 'notificacoes') {
      const current = await Notifications.getPermissionsAsync();
      if (current.granted || current.status === 'granted') return 'concedida';
      const requested = await Notifications.requestPermissionsAsync();
      if (requested.granted || requested.status === 'granted') return 'concedida';
      return requested.canAskAgain === false ? 'bloqueada' : 'negada';
    }

    if (permission === 'camara') {
      const current = await ImagePicker.getCameraPermissionsAsync();
      if (current.granted) return 'concedida';
      const requested = await ImagePicker.requestCameraPermissionsAsync();
      if (requested.granted) return 'concedida';
      return requested.canAskAgain === false ? 'bloqueada' : 'negada';
    }

    if (Platform.OS !== 'android') return 'concedida';
    const androidPermission = PermissionsAndroid.PERMISSIONS.RECORD_AUDIO;
    if (await PermissionsAndroid.check(androidPermission)) return 'concedida';
    const result = await PermissionsAndroid.request(androidPermission, {
      title: 'Permitir acesso ao microfone',
      message: 'O MEDLINK precisa do microfone apenas quando iniciar uma conversa de voz ou chamada.',
      buttonPositive: 'Permitir',
      buttonNegative: 'Agora não',
    });
    if (result === PermissionsAndroid.RESULTS.GRANTED) return 'concedida';
    if (result === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN) return 'bloqueada';
    return 'negada';
  } catch (error) {
    console.warn('[MEDLINK permissions] pedido falhou', permission, error);
    return 'negada';
  }
}
