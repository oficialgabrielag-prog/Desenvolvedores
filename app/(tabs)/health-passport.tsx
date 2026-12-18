import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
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

type RecordType = 'consultation' | 'exam' | 'vaccination' | 'medication' | 'allergy' | 'condition' | 'other';
type HealthRecord = {
  id: string;
  record_type: RecordType;
  title: string;
  details: string | null;
  recorded_on: string;
  verification_status: 'self_reported' | 'verified';
};

const recordTypes: { value: RecordType; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { value: 'consultation', label: 'Consulta', icon: 'calendar-outline' },
  { value: 'exam', label: 'Exame', icon: 'document-text-outline' },
  { value: 'vaccination', label: 'Vacina', icon: 'shield-checkmark-outline' },
  { value: 'medication', label: 'Medicação', icon: 'medkit-outline' },
  { value: 'allergy', label: 'Alergia', icon: 'alert-circle-outline' },
  { value: 'condition', label: 'Condição', icon: 'heart-outline' },
  { value: 'other', label: 'Outro', icon: 'folder-outline' },
];

function parseDate(value: string): string | null {
  const match = value.trim().match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!match) return null;
  const [, day, month, year] = match;
  const date = new Date(Number(year), Number(month) - 1, Number(day));
  if (date.getFullYear() !== Number(year) || date.getMonth() !== Number(month) - 1 || date.getDate() !== Number(day)) return null;
  return `${year}-${month}-${day}`;
}

function displayDate(value: string) {
  const [year, month, day] = value.slice(0, 10).split('-');
  return `${day}/${month}/${year}`;
}

export default function HealthPassport() {
  const [records, setRecords] = useState<HealthRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [modalVisible, setModalVisible] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [recordType, setRecordType] = useState<RecordType>('consultation');
  const [title, setTitle] = useState('');
  const [details, setDetails] = useState('');
  const [recordDate, setRecordDate] = useState(new Date().toLocaleDateString('pt-AO'));

  const loadRecords = useCallback(async () => {
    if (!supabase) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const { data, error } = await supabase
      .from('health_records')
      .select('id,record_type,title,details,recorded_on,verification_status')
      .order('recorded_on', { ascending: false })
      .limit(100);
    if (error) {
      Alert.alert('Não foi possível carregar', 'Verifique a ligação à MEDLINK e tente novamente.');
      setRecords([]);
    } else {
      setRecords((data ?? []) as HealthRecord[]);
    }
    setLoading(false);
  }, []);

  useEffect(() => { void loadRecords(); }, [loadRecords]);

  function openNewRecord() {
    setEditingId(null);
    setRecordType('consultation');
    setTitle('');
    setDetails('');
    setRecordDate(new Date().toLocaleDateString('pt-AO'));
    setModalVisible(true);
  }

  function openEditRecord(record: HealthRecord) {
    setEditingId(record.id);
    setRecordType(record.record_type);
    setTitle(record.title);
    setDetails(record.details ?? '');
    setRecordDate(displayDate(record.recorded_on));
    setModalVisible(true);
  }

  async function saveRecord() {
    const client = supabase;
    if (!client) {
      Alert.alert('Serviço indisponível', 'A ligação ao servidor não está configurada.');
      return;
    }
    const safeTitle = title.trim();
    const date = parseDate(recordDate);
    if (safeTitle.length < 2) {
      Alert.alert('Título obrigatório', 'Informe um título com pelo menos 2 caracteres.');
      return;
    }
    if (!date) {
      Alert.alert('Data inválida', 'Use o formato DD/MM/AAAA.');
      return;
    }
    if (details.length > 4000) {
      Alert.alert('Texto demasiado longo', 'Reduza os detalhes para no máximo 4.000 caracteres.');
      return;
    }

    setSaving(true);
    let error;
    if (editingId) {
      ({ error } = await client
        .from('health_records')
        .update({ record_type: recordType, title: safeTitle, details: details.trim() || null, recorded_on: date })
        .eq('id', editingId));
    } else {
      const { data: authData, error: authError } = await client.auth.getUser();
      if (authError || !authData.user) {
        setSaving(false);
        Alert.alert('Sessão necessária', 'Entre na sua conta para guardar um registo.');
        return;
      }
      ({ error } = await client.from('health_records').insert({
        patient_id: authData.user.id,
        record_type: recordType,
        title: safeTitle,
        details: details.trim() || null,
        recorded_on: date,
      }));
    }
    setSaving(false);
    if (error) {
      Alert.alert('Não foi possível guardar', 'O registo não foi alterado. Verifique os dados e tente novamente.');
      return;
    }
    setModalVisible(false);
    await loadRecords();
  }

  function deleteRecord(id: string) {
    const client = supabase;
    if (!client) return;
    Alert.alert('Eliminar registo', 'Este registo pessoal será removido do seu passaporte de saúde.', [
      { text: 'Manter', style: 'cancel' },
      {
        text: 'Eliminar',
        style: 'destructive',
        onPress: async () => {
          const { error } = await client.from('health_records').delete().eq('id', id);
          if (error) Alert.alert('Não foi possível eliminar', 'Tente novamente.');
          await loadRecords();
        },
      },
    ]);
  }

  return (
    <View style={s.page}>
      <View style={s.header}>
        <View style={{ flex: 1 }}>
          <Text style={s.eyebrow}>DADOS PESSOAIS DE SAÚDE</Text>
          <Text style={s.title}>Passaporte de saúde</Text>
          <Text style={s.subtitle}>Organize os seus registos num espaço privado.</Text>
        </View>
        <View style={s.headerIcon}><Ionicons name="document-text-outline" size={25} color={theme.colors.blue} /></View>
      </View>

      <View style={s.privacyNotice}>
        <Ionicons name="lock-closed-outline" size={18} color={theme.colors.success} />
        <Text style={s.privacyText}>Os registos são privados e só podem ser consultados pela sua conta. Os registos inseridos por si aparecem como não verificados.</Text>
      </View>

      <Pressable style={s.addButton} onPress={openNewRecord}>
        <Ionicons name="add-circle-outline" size={19} color="white" />
        <Text style={s.addButtonText}>Adicionar registo</Text>
      </Pressable>

      <View style={s.listHeader}>
        <Text style={s.sectionTitle}>O meu histórico</Text>
        <Pressable onPress={loadRecords} hitSlop={10}><Ionicons name="refresh" size={19} color={theme.colors.blue} /></Pressable>
      </View>

      {loading ? (
        <View style={s.center}><ActivityIndicator size="large" color={theme.colors.blue} /><Text style={s.helper}>A carregar os seus registos privados…</Text></View>
      ) : records.length === 0 ? (
        <View style={s.empty}>
          <View style={s.emptyIcon}><Ionicons name="folder-open-outline" size={29} color={theme.colors.blue} /></View>
          <Text style={s.emptyTitle}>Ainda não existem registos</Text>
          <Text style={s.emptyText}>Adicione consultas, exames, vacinas ou outras informações para organizar o seu histórico. Não serão criados dados médicos automaticamente.</Text>
        </View>
      ) : (
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={s.records}>
          {records.map(record => {
            const category = recordTypes.find(item => item.value === record.record_type);
            return (
              <View key={record.id} style={s.recordCard}>
                <View style={s.recordTop}>
                  <View style={s.recordIcon}><Ionicons name={category?.icon ?? 'document-outline'} size={19} color={theme.colors.blue} /></View>
                  <View style={{ flex: 1 }}>
                    <Text style={s.recordTitle}>{record.title}</Text>
                    <Text style={s.recordType}>{category?.label ?? 'Registo de saúde'} · {displayDate(record.recorded_on)}</Text>
                  </View>
                </View>
                {!!record.details && <Text style={s.recordDetails}>{record.details}</Text>}
                <View style={s.recordFooter}>
                  <View style={s.unverified}><Ionicons name="information-circle-outline" size={13} color="#946A1C" /><Text style={s.unverifiedText}>{record.verification_status === 'verified' ? 'Validado' : 'Registo pessoal · não verificado'}</Text></View>
                  {record.verification_status === 'self_reported' && (
                    <View style={s.actions}>
                      <Pressable onPress={() => openEditRecord(record)} hitSlop={8}><Ionicons name="create-outline" size={18} color={theme.colors.blue} /></Pressable>
                      <Pressable onPress={() => deleteRecord(record.id)} hitSlop={8}><Ionicons name="trash-outline" size={18} color={theme.colors.danger} /></Pressable>
                    </View>
                  )}
                </View>
              </View>
            );
          })}
        </ScrollView>
      )}

      <Text style={s.disclaimer}>Este passaporte é um organizador pessoal. Não é um diagnóstico, não valida informação clínica e não substitui um profissional de saúde.</Text>

      <Modal visible={modalVisible} transparent animationType="slide" onRequestClose={() => setModalVisible(false)}>
        <View style={s.modalBackdrop}>
          <View style={s.modalCard}>
            <View style={s.modalHeader}>
              <Text style={s.modalTitle}>{editingId ? 'Editar registo' : 'Novo registo de saúde'}</Text>
              <Pressable onPress={() => setModalVisible(false)} hitSlop={10}><Ionicons name="close" size={23} color={theme.colors.muted} /></Pressable>
            </View>
            <Text style={s.inputLabel}>Tipo de registo</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.typeChips}>
              {recordTypes.map(item => (
                <Pressable key={item.value} style={[s.typeChip, recordType === item.value && s.typeChipActive]} onPress={() => setRecordType(item.value)}>
                  <Text style={[s.typeChipText, recordType === item.value && s.typeChipTextActive]}>{item.label}</Text>
                </Pressable>
              ))}
            </ScrollView>
            <Text style={s.inputLabel}>Título</Text>
            <TextInput value={title} onChangeText={setTitle} placeholder="Ex.: Consulta de rotina" style={s.input} maxLength={160} />
            <Text style={s.inputLabel}>Data do registo</Text>
            <TextInput value={recordDate} onChangeText={setRecordDate} placeholder="DD/MM/AAAA" style={s.input} keyboardType="numbers-and-punctuation" maxLength={10} />
            <Text style={s.inputLabel}>Detalhes (opcional)</Text>
            <TextInput value={details} onChangeText={setDetails} placeholder="Notas pessoais. Evite partilhar informação que não seja necessária." style={[s.input, s.detailsInput]} multiline maxLength={4000} />
            <Pressable style={[s.saveButton, saving && s.disabled]} onPress={saveRecord} disabled={saving}>
              {saving ? <ActivityIndicator color="white" /> : <Text style={s.saveButtonText}>Guardar registo</Text>}
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: theme.colors.background, paddingHorizontal: 20, paddingTop: 22 },
  header: { flexDirection: 'row', alignItems: 'center', marginBottom: 15 },
  eyebrow: { fontSize: 9, fontWeight: '900', letterSpacing: 1.3, color: theme.colors.blue },
  title: { fontSize: 23, fontWeight: '900', color: theme.colors.navy, marginTop: 4 },
  subtitle: { fontSize: 11, color: theme.colors.muted, marginTop: 5 },
  headerIcon: { width: 48, height: 48, borderRadius: 16, backgroundColor: theme.colors.blueLight, alignItems: 'center', justifyContent: 'center', marginLeft: 10 },
  privacyNotice: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#E8F6F1', borderRadius: 13, padding: 12 },
  privacyText: { flex: 1, fontSize: 10, lineHeight: 15, color: '#3F7568' },
  addButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: theme.colors.blue, borderRadius: 13, padding: 13, marginTop: 14 },
  addButtonText: { fontSize: 12, fontWeight: '900', color: 'white' },
  listHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 22, marginBottom: 11 },
  sectionTitle: { fontSize: 15, fontWeight: '900', color: theme.colors.navy },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 },
  helper: { fontSize: 11, color: theme.colors.muted },
  empty: { backgroundColor: 'white', borderWidth: 1, borderColor: theme.colors.border, borderRadius: 18, padding: 22, alignItems: 'center', marginTop: 8 },
  emptyIcon: { width: 58, height: 58, borderRadius: 19, backgroundColor: theme.colors.blueLight, alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  emptyTitle: { fontSize: 14, fontWeight: '900', color: theme.colors.navy },
  emptyText: { fontSize: 11, lineHeight: 17, color: theme.colors.muted, textAlign: 'center', marginTop: 7 },
  records: { paddingBottom: 15 },
  recordCard: { backgroundColor: 'white', borderWidth: 1, borderColor: theme.colors.border, borderRadius: 15, padding: 13, marginBottom: 9 },
  recordTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  recordIcon: { width: 39, height: 39, borderRadius: 13, backgroundColor: theme.colors.blueLight, alignItems: 'center', justifyContent: 'center' },
  recordTitle: { fontSize: 12, fontWeight: '900', color: theme.colors.navy },
  recordType: { fontSize: 10, color: theme.colors.muted, marginTop: 3 },
  recordDetails: { fontSize: 11, lineHeight: 17, color: theme.colors.text, marginTop: 10 },
  recordFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 11 },
  unverified: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#FFF4DF', borderRadius: 20, paddingHorizontal: 8, paddingVertical: 5 },
  unverifiedText: { fontSize: 9, fontWeight: '800', color: '#946A1C' },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  disclaimer: { fontSize: 9, lineHeight: 14, color: '#9AA7B5', textAlign: 'center', paddingVertical: 12 },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(10,25,45,0.48)', justifyContent: 'flex-end' },
  modalCard: { backgroundColor: 'white', borderTopLeftRadius: 23, borderTopRightRadius: 23, padding: 20, paddingBottom: 30, maxHeight: '92%' },
  modalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  modalTitle: { fontSize: 17, fontWeight: '900', color: theme.colors.navy },
  inputLabel: { fontSize: 11, fontWeight: '800', color: theme.colors.text, marginTop: 11, marginBottom: 6 },
  typeChips: { gap: 7, paddingVertical: 3 },
  typeChip: { borderWidth: 1, borderColor: theme.colors.border, borderRadius: 20, paddingHorizontal: 11, paddingVertical: 8 },
  typeChipActive: { backgroundColor: theme.colors.blue, borderColor: theme.colors.blue },
  typeChipText: { fontSize: 10, fontWeight: '700', color: theme.colors.muted },
  typeChipTextActive: { color: 'white' },
  input: { backgroundColor: theme.colors.background, borderWidth: 1, borderColor: theme.colors.border, borderRadius: 11, padding: 11, fontSize: 12, color: theme.colors.text },
  detailsInput: { minHeight: 70, textAlignVertical: 'top' },
  saveButton: { backgroundColor: theme.colors.blue, borderRadius: 12, padding: 14, alignItems: 'center', marginTop: 17 },
  saveButtonText: { fontSize: 12, fontWeight: '900', color: 'white' },
  disabled: { opacity: 0.6 },
});
