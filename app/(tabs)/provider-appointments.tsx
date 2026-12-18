import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '@/lib/supabase';
import { theme } from '@/constants/theme';

type Request = {
  id: string;
  facility_id: string | null;
  professional_id: string | null;
  requested_at: string;
  reason: string | null;
  status: 'pending' | 'cancelled' | 'confirmed' | 'rejected';
  created_at: string;
};

export default function ProviderAppointments() {
  const [items, setItems] = useState<Request[]>([]);
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState<string | null>(null);
  const [hasProfile, setHasProfile] = useState(false);

  const load = useCallback(async () => {
    if (!supabase) { setLoading(false); return; }
    setLoading(true);
    const { data: userData } = await supabase.auth.getUser();
    if (!userData.user) {
      setItems([]);
      setHasProfile(false);
      setLoading(false);
      return;
    }
    const [professionals, facilities] = await Promise.all([
      supabase.from('health_professionals').select('id').eq('applicant_user_id', userData.user.id).eq('status', 'active').not('verified_at', 'is', null),
      supabase.from('health_facilities').select('id').eq('applicant_user_id', userData.user.id).eq('status', 'active').not('verified_at', 'is', null),
    ]);
    if (professionals.error || facilities.error) {
      Alert.alert('Não foi possível validar o perfil', 'Tente novamente mais tarde.');
      setLoading(false);
      return;
    }
    const professionalIds = (professionals.data ?? []).map(row => row.id);
    const facilityIds = (facilities.data ?? []).map(row => row.id);
    setHasProfile(professionalIds.length + facilityIds.length > 0);
    if (!professionalIds.length && !facilityIds.length) {
      setItems([]);
      setLoading(false);
      return;
    }
    let query = supabase.from('appointment_requests')
      .select('id,facility_id,professional_id,requested_at,reason,status,created_at')
      .order('requested_at', { ascending: true })
      .limit(100);
    if (professionalIds.length && facilityIds.length) {
      query = query.or('professional_id.in.(' + professionalIds.join(',') + '),facility_id.in.(' + facilityIds.join(',') + ')');
    } else if (professionalIds.length) {
      query = query.in('professional_id', professionalIds);
    } else {
      query = query.in('facility_id', facilityIds);
    }
    const { data, error } = await query;
    if (error) Alert.alert('Erro ao carregar pedidos', 'Verifique a ligação e tente novamente.');
    setItems((data ?? []) as Request[]);
    setLoading(false);
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function decide(item: Request, decision: 'confirmed' | 'rejected') {
    const client = supabase;
    if (!client) return;
    const action = decision === 'confirmed' ? 'confirmar' : 'recusar';
    Alert.alert(action === 'confirmar' ? 'Confirmar consulta' : 'Recusar pedido', 'Pretende ' + action + ' este pedido?', [
      { text: 'Voltar', style: 'cancel' },
      {
        text: action === 'confirmar' ? 'Confirmar' : 'Recusar',
        style: decision === 'rejected' ? 'destructive' : 'default',
        onPress: async () => {
          setWorking(item.id);
          const { data, error } = await client.functions.invoke('medlink-provider', {
            body: { action: 'set_appointment_status', appointment_id: item.id, decision },
          });
          setWorking(null);
          if (error || data?.error) {
            Alert.alert('Não foi possível actualizar', data?.error ?? 'Verifique a ligação e tente novamente.');
          } else {
            Alert.alert('Pedido actualizado', decision === 'confirmed' ? 'Consulta confirmada.' : 'Pedido recusado.');
          }
          await load();
        },
      },
    ]);
  }

  return (
    <View style={s.page}>
      <View style={s.header}>
        <Pressable onPress={() => router.back()} hitSlop={10}><Ionicons name="arrow-back" size={22} color={theme.colors.navy} /></Pressable>
        <View style={{ flex: 1 }}>
          <Text style={s.title}>Pedidos de consulta</Text>
          <Text style={s.subtitle}>Painel do profissional ou unidade verificada</Text>
        </View>
        <Pressable onPress={() => void load()} hitSlop={10}><Ionicons name="refresh" size={20} color={theme.colors.blue} /></Pressable>
      </View>
      {loading ? <View style={s.center}><ActivityIndicator color={theme.colors.blue} /></View> : !hasProfile ? (
        <View style={s.empty}>
          <Ionicons name="shield-checkmark-outline" size={32} color={theme.colors.muted} />
          <Text style={s.emptyTitle}>Perfil ainda não verificado</Text>
          <Text style={s.emptyText}>Este painel fica disponível quando a sua candidatura profissional ou unidade de saúde estiver activa e verificada.</Text>
        </View>
      ) : (
        <ScrollView contentContainerStyle={s.content}>
          {items.length === 0 ? <View style={s.empty}>
            <Ionicons name="calendar-outline" size={30} color={theme.colors.muted} />
            <Text style={s.emptyTitle}>Sem pedidos de consulta</Text>
            <Text style={s.emptyText}>Os novos pedidos associados ao seu perfil aparecerão aqui.</Text>
          </View> : items.map(item => (
            <View key={item.id} style={s.card}>
              <View style={s.row}>
                <Text style={s.cardTitle}>Pedido de consulta</Text>
                <Text style={[s.status, item.status === 'pending' ? s.pending : item.status === 'confirmed' ? s.confirmed : s.other]}>
                  {item.status === 'pending' ? 'Pendente' : item.status === 'confirmed' ? 'Confirmado' : item.status === 'rejected' ? 'Recusado' : 'Cancelado'}
                </Text>
              </View>
              <View style={s.metaRow}>
                <Ionicons name="time-outline" size={15} color={theme.colors.muted} />
                <Text style={s.meta}>{new Date(item.requested_at).toLocaleString('pt-AO')}</Text>
              </View>
              {!!item.reason && <Text style={s.reason}>Observação: {item.reason}</Text>}
              {item.status === 'pending' && (
                <View style={s.actions}>
                  <Pressable disabled={!!working} onPress={() => void decide(item, 'confirmed')} style={[s.action, s.confirm, !!working && s.disabled]}>
                    {working === item.id ? <ActivityIndicator color="white" /> : <Ionicons name="checkmark" size={17} color="white" />}
                    <Text style={s.actionText}>Confirmar</Text>
                  </Pressable>
                  <Pressable disabled={!!working} onPress={() => void decide(item, 'rejected')} style={[s.action, s.reject, !!working && s.disabled]}>
                    <Ionicons name="close" size={17} color={theme.colors.danger} />
                    <Text style={[s.actionText, { color: theme.colors.danger }]}>Recusar</Text>
                  </Pressable>
                </View>
              )}
            </View>
          ))}
        </ScrollView>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: theme.colors.background },
  header: { flexDirection: 'row', alignItems: 'center', gap: 13, paddingHorizontal: 19, paddingTop: 22, paddingBottom: 15, borderBottomWidth: 1, borderBottomColor: theme.colors.border },
  title: { fontSize: 19, fontWeight: '900', color: theme.colors.navy },
  subtitle: { fontSize: 10, color: theme.colors.muted, marginTop: 3 },
  content: { padding: 17, paddingBottom: 36 },
  card: { backgroundColor: 'white', borderRadius: 15, borderWidth: 1, borderColor: theme.colors.border, padding: 14, marginBottom: 10 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  cardTitle: { fontSize: 13, fontWeight: '900', color: theme.colors.navy },
  status: { fontSize: 9, fontWeight: '900', paddingHorizontal: 9, paddingVertical: 5, borderRadius: 20, overflow: 'hidden' },
  pending: { color: '#875B08', backgroundColor: '#FFF4DF' },
  confirmed: { color: '#16866A', backgroundColor: '#E8F6F1' },
  other: { color: theme.colors.muted, backgroundColor: '#F1F3F5' },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 12 },
  meta: { fontSize: 10, color: theme.colors.muted },
  reason: { fontSize: 11, lineHeight: 17, color: theme.colors.text, marginTop: 10 },
  actions: { flexDirection: 'row', gap: 9, marginTop: 14 },
  action: { flex: 1, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6, padding: 11, borderRadius: 10 },
  confirm: { backgroundColor: theme.colors.blue },
  reject: { backgroundColor: '#FCEBEC' },
  actionText: { fontSize: 11, fontWeight: '900', color: 'white' },
  disabled: { opacity: 0.55 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 28, paddingVertical: 45 },
  emptyTitle: { fontSize: 14, fontWeight: '900', color: theme.colors.navy, marginTop: 10, textAlign: 'center' },
  emptyText: { fontSize: 11, lineHeight: 17, color: theme.colors.muted, textAlign: 'center', marginTop: 7 },
});
