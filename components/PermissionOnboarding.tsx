import { useState } from 'react';
import { Linking, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ensurePermission, type MedlinkPermission, type MedlinkPermissionStatus } from '@/lib/permissions';
import { theme } from '@/constants/theme';
import { registerPushDevice } from '@/lib/push';

type Props = { userId: string; onClose: () => void };

const ITEMS: { key: MedlinkPermission; title: string; detail: string; icon: 'notifications-outline' | 'mic-outline' | 'camera-outline' }[] = [
  { key: 'notificacoes', title: 'Notificações', detail: 'Receba actualizações de consultas, mensagens e alertas importantes.', icon: 'notifications-outline' },
  { key: 'microfone', title: 'Microfone', detail: 'Permite chamadas de voz e conversas por voz com o MEDLINK Brain.', icon: 'mic-outline' },
  { key: 'camara', title: 'Câmara', detail: 'Permite videochamadas e capturar imagens quando escolher utilizar essa função.', icon: 'camera-outline' },
];

export default function PermissionOnboarding({ userId, onClose }: Props) {
  const [statuses, setStatuses] = useState<Partial<Record<MedlinkPermission, MedlinkPermissionStatus>>>({});
  const [busy, setBusy] = useState<MedlinkPermission | null>(null);

  async function request(permission: MedlinkPermission) {
    setBusy(permission);
    const status = await ensurePermission(permission);
    setStatuses(current => ({ ...current, [permission]: status }));
    setBusy(null);
    if (permission === 'notificacoes' && status === 'concedida') void registerPushDevice(userId);
    if (status === 'bloqueada') {
      // The user may open settings explicitly from the card below.
    }
  }

  const statusLabel = (permission: MedlinkPermission) => {
    const status = statuses[permission];
    if (status === 'concedida') return 'Autorizada';
    if (status === 'bloqueada') return 'Bloqueada nas definições';
    if (status === 'negada') return 'Ainda não autorizada';
    return 'Por verificar';
  };

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={s.backdrop}>
        <View style={s.card}>
          <Text style={s.eyebrow}>CONFIGURAÇÃO INICIAL</Text>
          <Text style={s.title}>Permissões do MEDLINK</Text>
          <Text style={s.intro}>Escolha o que autoriza. Pode ignorar agora; cada permissão também será pedida quando utilizar a respectiva função.</Text>
          {ITEMS.map(item => (
            <View key={item.key} style={s.permissionCard}>
              <View style={s.icon}><Ionicons name={item.icon} size={21} color={theme.colors.blue}/></View>
              <View style={s.info}>
                <Text style={s.name}>{item.title}</Text>
                <Text style={s.detail}>{item.detail}</Text>
                <Text style={s.status}>{statusLabel(item.key)}</Text>
                {statuses[item.key] === 'bloqueada' ? (
                  <Pressable onPress={() => void Linking.openSettings()} style={s.action}><Text style={s.actionText}>Abrir definições</Text></Pressable>
                ) : statuses[item.key] !== 'concedida' ? (
                  <Pressable disabled={busy === item.key} onPress={() => void request(item.key)} style={s.action}>
                    <Text style={s.actionText}>{busy === item.key ? 'A solicitar…' : 'Permitir'}</Text>
                  </Pressable>
                ) : null}
              </View>
            </View>
          ))}
          <Pressable onPress={onClose} style={s.close}><Text style={s.closeText}>Continuar para o MEDLINK</Text></Pressable>
          <Text style={s.footnote}>Nenhuma permissão é activada sem a sua autorização.</Text>
        </View>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(10,25,45,0.55)', justifyContent: 'center', padding: 16 },
  card: { backgroundColor: 'white', borderRadius: 22, padding: 18, maxHeight: '94%' },
  eyebrow: { color: theme.colors.blue, fontSize: 9, fontWeight: '900', letterSpacing: 1.2 },
  title: { color: theme.colors.navy, fontSize: 21, fontWeight: '900', marginTop: 5 },
  intro: { color: theme.colors.muted, fontSize: 11, lineHeight: 17, marginTop: 7, marginBottom: 12 },
  permissionCard: { flexDirection: 'row', gap: 10, padding: 11, borderRadius: 14, borderWidth: 1, borderColor: theme.colors.border, marginTop: 8 },
  icon: { width: 40, height: 40, borderRadius: 12, backgroundColor: theme.colors.blueLight, alignItems: 'center', justifyContent: 'center' },
  info: { flex: 1 },
  name: { color: theme.colors.text, fontSize: 12, fontWeight: '900' },
  detail: { color: theme.colors.muted, fontSize: 10, lineHeight: 14, marginTop: 2 },
  status: { color: theme.colors.blue, fontSize: 10, fontWeight: '800', marginTop: 5 },
  action: { alignSelf: 'flex-start', paddingVertical: 5 },
  actionText: { color: theme.colors.blue, fontSize: 10, fontWeight: '900' },
  close: { backgroundColor: theme.colors.blue, borderRadius: 13, padding: 13, alignItems: 'center', marginTop: 15 },
  closeText: { color: 'white', fontSize: 12, fontWeight: '900' },
  footnote: { color: theme.colors.muted, fontSize: 9, textAlign: 'center', marginTop: 9 },
});
