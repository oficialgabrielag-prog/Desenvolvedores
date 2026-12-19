import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '@/lib/supabase';
import { theme } from '@/constants/theme';
import { ClickableName } from '@/components/ClickableName';

type Facility = { id: string; name: string; municipality: string; province: string };
type Professional = { id: string; applicant_user_id: string; full_name: string; specialty: string; municipality: string; province: string };
type AppointmentRequest = {
  id: string;
  facility_id: string | null;
  professional_id: string | null;
  requested_at: string;
  reason: string | null;
  status: 'pending' | 'cancelled' | 'confirmed' | 'rejected';
  created_at: string;
};

const statusLabels: Record<AppointmentRequest['status'], string> = {
  pending: 'A aguardar validação',
  cancelled: 'Cancelado',
  confirmed: 'Confirmado pela unidade',
  rejected: 'Não aceite',
};

function parseRequestedDate(value: string): Date | null {
  const match = value.trim().match(/^(\d{2})\/(\d{2})\/(\d{4})\s+(\d{2}):(\d{2})$/);
  if (!match) return null;
  const [, day, month, year, hour, minute] = match;
  const result = new Date(Number(year), Number(month) - 1, Number(day), Number(hour), Number(minute));
  if (
    result.getFullYear() !== Number(year) ||
    result.getMonth() !== Number(month) - 1 ||
    result.getDate() !== Number(day) ||
    result.getHours() !== Number(hour) ||
    result.getMinutes() !== Number(minute)
  ) return null;
  return result;
}

function formatDate(value: string) {
  return new Date(value).toLocaleString('pt-AO', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function Appointments() {
  const [facilities, setFacilities] = useState<Facility[]>([]);
  const [professionals, setProfessionals] = useState<Professional[]>([]);
  const [requests, setRequests] = useState<AppointmentRequest[]>([]);
  const [targetType, setTargetType] = useState<'facility' | 'professional'>('facility');
  const [selectedTarget, setSelectedTarget] = useState('');
  const [requestedDate, setRequestedDate] = useState('');
  const [reason, setReason] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const targets = useMemo(() => targetType === 'facility' ? facilities : professionals, [targetType, facilities, professionals]);

  const loadData = useCallback(async () => {
    if (!supabase) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const [facilityResult, professionalResult, requestResult] = await Promise.all([
      supabase
        .from('health_facilities')
        .select('id,name,municipality,province')
        .eq('status', 'active')
        .not('verified_at', 'is', null)
        .order('name')
        .limit(100),
      supabase
        .from('health_professionals')
        .select('id,applicant_user_id,full_name,specialty,municipality,province')
        .eq('status', 'active')
        .not('verified_at', 'is', null)
        .order('full_name')
        .limit(100),
      supabase
        .from('appointment_requests')
        .select('id,facility_id,professional_id,requested_at,reason,status,created_at')
        .order('created_at', { ascending: false })
        .limit(50),
    ]);

    if (facilityResult.error || professionalResult.error || requestResult.error) {
      Alert.alert('Não foi possível carregar', 'Verifique a ligação à MEDLINK e tente novamente.');
    } else {
      setFacilities((facilityResult.data ?? []) as Facility[]);
      setProfessionals((professionalResult.data ?? []) as Professional[]);
      setRequests((requestResult.data ?? []) as AppointmentRequest[]);
    }
    setLoading(false);
  }, []);

  useEffect(() => { void loadData(); }, [loadData]);

  useEffect(() => {
    if (!targets.some(item => item.id === selectedTarget)) setSelectedTarget('');
  }, [targets, selectedTarget]);

  async function submitRequest() {
    if (!supabase) {
      Alert.alert('Serviço indisponível', 'A ligação ao servidor não está configurada.');
      return;
    }
    if (!selectedTarget) {
      Alert.alert('Escolha o destino', 'Seleccione uma unidade ou um profissional verificado.');
      return;
    }
    const date = parseRequestedDate(requestedDate);
    if (!date || date.getTime() <= Date.now() + 15 * 60 * 1000) {
      Alert.alert('Data inválida', 'Use DD/MM/AAAA HH:MM e escolha uma data pelo menos 15 minutos no futuro.');
      return;
    }

    setSubmitting(true);
    const { data: authData, error: authError } = await supabase.auth.getUser();
    if (authError || !authData.user) {
      setSubmitting(false);
      Alert.alert('Sessão necessária', 'Entre na sua conta para pedir uma consulta.');
      return;
    }

    const payload = {
      patient_id: authData.user.id,
      facility_id: targetType === 'facility' ? selectedTarget : null,
      professional_id: targetType === 'professional' ? selectedTarget : null,
      requested_at: date.toISOString(),
      reason: reason.trim() || null,
    };
    const { error } = await supabase.from('appointment_requests').insert(payload);
    setSubmitting(false);
    if (error) {
      Alert.alert('Pedido não enviado', 'O destino pode ter deixado de estar disponível. Actualize a lista e tente novamente.');
      return;
    }

    setRequestedDate('');
    setReason('');
    setSelectedTarget('');
    Alert.alert('Pedido enviado', 'O pedido ficou pendente. A consulta só estará confirmada depois da validação pela unidade ou profissional.');
    await loadData();
  }

  async function cancelRequest(id: string) {
    const client = supabase;
    if (!client) return;
    Alert.alert('Cancelar pedido', 'Tem a certeza de que pretende cancelar este pedido?', [
      { text: 'Manter', style: 'cancel' },
      {
        text: 'Cancelar pedido',
        style: 'destructive',
        onPress: async () => {
          const { data, error } = await client
            .from('appointment_requests')
            .update({ status: 'cancelled' })
            .eq('id', id)
            .eq('status', 'pending')
            .select('id')
            .maybeSingle();
          if (error || !data) {
            Alert.alert('Não foi possível cancelar', 'O pedido pode já ter sido actualizado. Actualize a lista.');
          }
          await loadData();
        },
      },
    ]);
  }

  function getTargetLabel(request: AppointmentRequest) {
    if (request.facility_id) {
      const facility = facilities.find(item => item.id === request.facility_id);
      return facility?.name ?? 'Unidade de saúde';
    }
    const professional = professionals.find(item => item.id === request.professional_id);
    return professional ? `${professional.full_name} · ${professional.specialty}` : 'Profissional de saúde';
  }

  return (
    <ScrollView style={s.page} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
      <Text style={s.eyebrow}>MARCAÇÕES E ACOMPANHAMENTO</Text>
      <Text style={s.title}>As minhas consultas</Text>
      <Text style={s.subtitle}>Envie um pedido a uma unidade ou profissional com credenciais verificadas.</Text>

      <View style={s.notice}>
        <Ionicons name="information-circle-outline" size={19} color={theme.colors.blue} />
        <Text style={s.noticeText}>O envio não confirma a consulta. A unidade ou profissional terá de validar o pedido.</Text>
      </View>

      <View style={s.form}>
        <Text style={s.sectionTitle}>Novo pedido de consulta</Text>
        <View style={s.switchRow}>
          <Pressable style={[s.switchButton, targetType === 'facility' && s.switchActive]} onPress={() => setTargetType('facility')}>
            <Text style={[s.switchText, targetType === 'facility' && s.switchTextActive]}>Unidade de saúde</Text>
          </Pressable>
          <Pressable style={[s.switchButton, targetType === 'professional' && s.switchActive]} onPress={() => setTargetType('professional')}>
            <Text style={[s.switchText, targetType === 'professional' && s.switchTextActive]}>Profissional</Text>
          </Pressable>
        </View>

        {loading ? (
          <ActivityIndicator color={theme.colors.blue} style={{ marginVertical: 20 }} />
        ) : targets.length === 0 ? (
          <View style={s.emptyTargets}>
            <Ionicons name="business-outline" size={25} color={theme.colors.muted} />
            <Text style={s.emptyTitle}>Sem opções verificadas disponíveis</Text>
            <Text style={s.emptyText}>Ainda não há {targetType === 'facility' ? 'unidades de saúde' : 'profissionais'} activos no directório. Não mostramos entidades não verificadas.</Text>
          </View>
        ) : (
          <View style={s.targetList}>
            {targets.map(item => {
              const label = targetType === 'facility'
                ? (item as Facility).name
                : (item as Professional).full_name;
              const detail = targetType === 'facility'
                ? `${(item as Facility).municipality}, ${(item as Facility).province}`
                : `${(item as Professional).specialty} · ${(item as Professional).municipality}`;
              const active = selectedTarget === item.id;
              return (
                <Pressable key={item.id} style={[s.targetItem, active && s.targetSelected]} onPress={() => setSelectedTarget(item.id)}>
                  <View style={{ flex: 1 }}>
                    {targetType === 'professional' ? <ClickableName name={label} userId={(item as Professional).applicant_user_id} style={s.targetName}/> : <Text style={s.targetName}>{label}</Text>}
                    <Text style={s.targetDetail}>{detail}</Text>
                  </View>
                  <Ionicons name={active ? 'radio-button-on' : 'radio-button-off'} size={20} color={active ? theme.colors.blue : theme.colors.muted} />
                </Pressable>
              );
            })}
          </View>
        )}

        <Text style={s.inputLabel}>Data e hora pretendidas</Text>
        <TextInput
          value={requestedDate}
          onChangeText={setRequestedDate}
          placeholder="DD/MM/AAAA HH:MM"
          placeholderTextColor="#9AA8B7"
          keyboardType="numbers-and-punctuation"
          style={s.input}
          maxLength={16}
        />
        <Text style={s.helper}>Exemplo: 25/12/2026 09:30 (hora local de Angola).</Text>

        <Text style={s.inputLabel}>Observação geral (opcional)</Text>
        <TextInput
          value={reason}
          onChangeText={setReason}
          placeholder="Escreva apenas uma nota breve, sem dados clínicos sensíveis."
          placeholderTextColor="#9AA8B7"
          style={[s.input, s.reasonInput]}
          multiline
          maxLength={500}
        />

        <Pressable style={[s.submit, (submitting || loading || targets.length === 0) && s.disabled]} onPress={submitRequest} disabled={submitting || loading || targets.length === 0}>
          {submitting ? <ActivityIndicator color="white" /> : <Ionicons name="send-outline" size={17} color="white" />}
          <Text style={s.submitText}>{submitting ? 'A enviar pedido…' : 'Enviar pedido de consulta'}</Text>
        </Pressable>
      </View>

      <View style={s.historyHeader}>
        <Text style={s.sectionTitle}>Histórico de pedidos</Text>
        <Pressable onPress={loadData} hitSlop={10}><Ionicons name="refresh" size={19} color={theme.colors.blue} /></Pressable>
      </View>

      {loading ? (
        <ActivityIndicator color={theme.colors.blue} style={{ marginTop: 18 }} />
      ) : requests.length === 0 ? (
        <View style={s.emptyHistory}>
          <Ionicons name="calendar-outline" size={27} color={theme.colors.muted} />
          <Text style={s.emptyTitle}>Ainda não tem pedidos</Text>
          <Text style={s.emptyText}>Os seus pedidos enviados aparecerão aqui.</Text>
        </View>
      ) : requests.map(request => (
        <View key={request.id} style={s.requestCard}>
          <View style={s.requestTop}>
            <Text style={s.requestTitle}>{getTargetLabel(request)}</Text>
            <View style={[s.statusPill, request.status === 'confirmed' ? s.statusConfirmed : request.status === 'cancelled' ? s.statusCancelled : s.statusPending]}>
              <Text style={s.statusText}>{statusLabels[request.status]}</Text>
            </View>
          </View>
          <View style={s.requestDate}>
            <Ionicons name="time-outline" size={15} color={theme.colors.muted} />
            <Text style={s.requestDateText}>{formatDate(request.requested_at)}</Text>
          </View>
          {!!request.reason && <Text style={s.requestReason}>{request.reason}</Text>}
          {request.status === 'pending' && (
            <Pressable style={s.cancelButton} onPress={() => cancelRequest(request.id)}>
              <Text style={s.cancelText}>Cancelar pedido</Text>
            </Pressable>
          )}
        </View>
      ))}

      <Text style={s.disclaimer}>Em caso de emergência, procure assistência presencial imediata. A MEDLINK não substitui os serviços de emergência.</Text>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: theme.colors.background },
  content: { padding: 20, paddingTop: 23, paddingBottom: 35 },
  eyebrow: { fontSize: 9, fontWeight: '900', letterSpacing: 1.3, color: theme.colors.blue },
  title: { fontSize: 25, fontWeight: '900', color: theme.colors.navy, marginTop: 5 },
  subtitle: { fontSize: 12, lineHeight: 18, color: theme.colors.muted, marginTop: 6 },
  notice: { flexDirection: 'row', gap: 9, alignItems: 'center', backgroundColor: theme.colors.blueLight, borderRadius: 13, padding: 12, marginTop: 17 },
  noticeText: { flex: 1, fontSize: 10, lineHeight: 16, color: theme.colors.navy },
  form: { backgroundColor: 'white', borderRadius: 18, borderWidth: 1, borderColor: theme.colors.border, padding: 15, marginTop: 17 },
  sectionTitle: { fontSize: 15, fontWeight: '900', color: theme.colors.navy },
  switchRow: { flexDirection: 'row', gap: 8, marginTop: 13, marginBottom: 10 },
  switchButton: { flex: 1, borderWidth: 1, borderColor: theme.colors.border, borderRadius: 10, padding: 10, alignItems: 'center' },
  switchActive: { backgroundColor: theme.colors.blue, borderColor: theme.colors.blue },
  switchText: { fontSize: 10, fontWeight: '800', color: theme.colors.muted },
  switchTextActive: { color: 'white' },
  targetList: { gap: 7, marginTop: 4, marginBottom: 8 },
  targetItem: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderColor: theme.colors.border, borderRadius: 11, padding: 11 },
  targetSelected: { borderColor: theme.colors.blue, backgroundColor: '#F0F7FD' },
  targetName: { fontSize: 11, fontWeight: '900', color: theme.colors.navy },
  targetDetail: { fontSize: 10, color: theme.colors.muted, marginTop: 3 },
  emptyTargets: { alignItems: 'center', backgroundColor: theme.colors.background, borderRadius: 12, padding: 17, marginTop: 5, marginBottom: 9 },
  emptyTitle: { fontSize: 12, fontWeight: '900', color: theme.colors.navy, marginTop: 8, textAlign: 'center' },
  emptyText: { fontSize: 10, lineHeight: 16, color: theme.colors.muted, textAlign: 'center', marginTop: 5 },
  inputLabel: { fontSize: 11, fontWeight: '800', color: theme.colors.text, marginTop: 13, marginBottom: 6 },
  input: { backgroundColor: theme.colors.background, borderWidth: 1, borderColor: theme.colors.border, borderRadius: 11, padding: 12, color: theme.colors.text, fontSize: 12 },
  reasonInput: { minHeight: 72, textAlignVertical: 'top' },
  helper: { fontSize: 9, color: theme.colors.muted, marginTop: 5 },
  submit: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: theme.colors.blue, borderRadius: 12, padding: 14, marginTop: 17 },
  submitText: { color: 'white', fontSize: 11, fontWeight: '900' },
  disabled: { opacity: 0.55 },
  historyHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 25, marginBottom: 11 },
  emptyHistory: { backgroundColor: 'white', borderWidth: 1, borderColor: theme.colors.border, borderRadius: 16, alignItems: 'center', padding: 22 },
  requestCard: { backgroundColor: 'white', borderWidth: 1, borderColor: theme.colors.border, borderRadius: 15, padding: 13, marginBottom: 9 },
  requestTop: { gap: 8 },
  requestTitle: { fontSize: 12, fontWeight: '900', color: theme.colors.navy },
  statusPill: { alignSelf: 'flex-start', borderRadius: 20, paddingHorizontal: 9, paddingVertical: 5 },
  statusPending: { backgroundColor: '#FFF4DF' },
  statusConfirmed: { backgroundColor: '#E8F6F1' },
  statusCancelled: { backgroundColor: '#F1F3F5' },
  statusText: { fontSize: 9, fontWeight: '800', color: theme.colors.text },
  requestDate: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 9 },
  requestDateText: { fontSize: 10, color: theme.colors.muted },
  requestReason: { fontSize: 10, color: theme.colors.text, marginTop: 8 },
  cancelButton: { alignSelf: 'flex-start', marginTop: 11, paddingVertical: 5 },
  cancelText: { fontSize: 10, color: theme.colors.danger, fontWeight: '800' },
  disclaimer: { fontSize: 9, lineHeight: 14, color: '#9AA7B5', textAlign: 'center', marginTop: 20 },
});
