import { useCallback, useEffect, useState } from 'react';
import { router } from 'expo-router';
import { ActivityIndicator, Image, Linking, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '@/lib/supabase';
import { theme } from '@/constants/theme';
import { ClickableName } from '@/components/ClickableName';

type ProfessionalType =
  | 'doctor'
  | 'nurse'
  | 'dentist'
  | 'pharmacist'
  | 'psychologist'
  | 'physiotherapist'
  | 'midwife'
  | 'other';

type Professional = {
  id: string;
  applicant_user_id: string;
  full_name: string;
  professional_type: ProfessionalType;
  specialty: string;
  province: string;
  municipality: string;
  public_phone: string | null;
  public_whatsapp: string | null;
  consultation_mode: 'in_person' | 'online' | 'both';
  about: string | null;
  avatar_url?: string | null;
};

const categories: { label: string; value: 'all' | ProfessionalType }[] = [
  { label: 'Todos', value: 'all' },
  { label: 'Médicos', value: 'doctor' },
  { label: 'Enfermeiros', value: 'nurse' },
  { label: 'Dentistas', value: 'dentist' },
  { label: 'Farmacêuticos', value: 'pharmacist' },
  { label: 'Psicólogos', value: 'psychologist' },
  { label: 'Fisioterapeutas', value: 'physiotherapist' },
  { label: 'Parteiras', value: 'midwife' },
  { label: 'Outros', value: 'other' },
];

const typeLabels: Record<ProfessionalType, string> = {
  doctor: 'Médico',
  nurse: 'Enfermeiro',
  dentist: 'Dentista',
  pharmacist: 'Farmacêutico',
  psychologist: 'Psicólogo',
  physiotherapist: 'Fisioterapeuta',
  midwife: 'Parteira',
  other: 'Profissional de saúde',
};

const consultationLabels = {
  in_person: 'Presencial',
  online: 'Online',
  both: 'Presencial e online',
} as const;

export default function Professionals() {
  const [query, setQuery] = useState('');
  const [selectedType, setSelectedType] = useState<'all' | ProfessionalType>('all');
  const [professionals, setProfessionals] = useState<Professional[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadProfessionals = useCallback(async () => {
    if (!supabase) {
      setError('A ligação ao directório ainda não está configurada.');
      setProfessionals([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError('');

    let request = supabase
      .from('health_professionals')
      .select('id,applicant_user_id,full_name,professional_type,specialty,province,municipality,public_phone,public_whatsapp,consultation_mode,about')
      .eq('status', 'active')
      .not('verified_at', 'is', null)
      .order('full_name', { ascending: true })
      .limit(60);

    if (selectedType !== 'all') {
      request = request.eq('professional_type', selectedType);
    }

    // Keep PostgREST filter syntax out of user-controlled search text.
    const term = query
      .trim()
      .replace(/[^\u00C0-\u024F\p{L}\p{N}\s-]/gu, ' ')
      .replace(/\s+/g, ' ')
      .slice(0, 80);

    if (term) {
      const pattern = `%${term}%`;
      request = request.or(
        `full_name.ilike.${pattern},specialty.ilike.${pattern},province.ilike.${pattern},municipality.ilike.${pattern}`,
      );
    }

    const { data, error: requestError } = await request;
    if (requestError) {
      setProfessionals([]);
      setError('Não foi possível carregar o directório. Verifique a ligação e tente novamente.');
    } else {
      const rows = (data ?? []) as Professional[];
      const ids = rows.map(row => row.applicant_user_id).filter(Boolean);
      const { data: publicProfiles } = ids.length
        ? await supabase.from('medlink_public_profiles').select('user_id,avatar_url').in('user_id', ids)
        : { data: [] };
      const avatarMap = new Map((publicProfiles ?? []).map((profile: {user_id:string;avatar_url:string|null}) => [profile.user_id, profile.avatar_url]));
      setProfessionals(rows.map(row => ({ ...row, avatar_url: avatarMap.get(row.applicant_user_id) ?? null })));
    }
    setLoading(false);
  }, [query, selectedType]);

  useEffect(() => {
    loadProfessionals();
  }, [loadProfessionals]);

  function contact(phone: string | null, whatsapp: string | null) {
    const useWhatsApp = Boolean(whatsapp);
    const value = whatsapp || phone;
    if (!value) return;

    const digits = value.replace(/[^+0-9]/g, '');
    const url = useWhatsApp
      ? `https://wa.me/${digits.replace(/^\+/, '')}`
      : `tel:${digits}`;

    Linking.openURL(url).catch(() => {
      setError('Não foi possível abrir a aplicação de contacto.');
    });
  }

  return (
    <View style={s.page}>
      <View style={s.headingRow}>
        <View style={{ flex: 1 }}>
          <Text style={s.eyebrow}>REDE DE CUIDADOS DE SAÚDE</Text>
          <Text style={s.title}>Profissionais</Text>
          <Text style={s.subtitle}>Encontre especialistas com credenciais verificadas pela MEDLINK.</Text>
        </View>
        <View style={s.headingIcon}>
          <Ionicons name="people-outline" size={24} color={theme.colors.blue} />
        </View>
      </View>

      <Pressable style={s.applyButton} onPress={() => router.push('/apply?kind=professional')}>
        <Ionicons name="document-text-outline" size={17} color="white" />
        <Text style={s.applyButtonText}>Sou profissional — candidatar-me</Text>
        <Ionicons name="arrow-forward" size={16} color="white" />
      </Pressable>

      <View style={s.searchBox}>
        <Ionicons name="search" size={19} color="#8B9BAE" />
        <TextInput
          value={query}
          onChangeText={setQuery}
          onSubmitEditing={loadProfessionals}
          returnKeyType="search"
          placeholder="Nome, especialidade ou município"
          placeholderTextColor="#9AA8B7"
          style={s.input}
        />
        {query.length > 0 && (
          <Pressable onPress={() => setQuery('')} hitSlop={10}>
            <Ionicons name="close-circle" size={19} color="#9AA8B7" />
          </Pressable>
        )}
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={s.chips}
      >
        {categories.map(item => (
          <Pressable
            key={item.value}
            onPress={() => setSelectedType(item.value)}
            style={[s.chip, selectedType === item.value && s.chipActive]}
          >
            <Text style={[s.chipText, selectedType === item.value && s.chipTextActive]}>
              {item.label}
            </Text>
          </Pressable>
        ))}
      </ScrollView>

      <View style={s.resultHeader}>
        <Text style={s.resultTitle}>{loading ? 'A procurar…' : 'Directório profissional'}</Text>
        {!loading && <Text style={s.resultCount}>{professionals.length} resultado(s)</Text>}
      </View>

      {loading ? (
        <View style={s.center}>
          <ActivityIndicator size="large" color={theme.colors.blue} />
          <Text style={s.helper}>A carregar profissionais verificados…</Text>
        </View>
      ) : error ? (
        <View style={s.empty}>
          <Ionicons name="cloud-offline-outline" size={34} color={theme.colors.muted} />
          <Text style={s.emptyTitle}>Directório indisponível</Text>
          <Text style={s.emptyText}>{error}</Text>
          <Pressable style={s.retry} onPress={loadProfessionals}>
            <Text style={s.retryText}>Tentar novamente</Text>
          </Pressable>
        </View>
      ) : professionals.length === 0 ? (
        <View style={s.empty}>
          <View style={s.emptyIcon}>
            <Ionicons name="person-add-outline" size={28} color={theme.colors.blue} />
          </View>
          <Text style={s.emptyTitle}>
            {query.trim() ? 'Nenhum profissional encontrado' : 'Directório em preparação'}
          </Text>
          <Text style={s.emptyText}>
            {query.trim()
              ? 'Experimente outro nome, especialidade ou município.'
              : 'Os profissionais serão apresentados depois da confirmação das suas credenciais pela equipa MEDLINK. Não publicamos perfis por confirmar.'}
          </Text>
          {query.trim().length > 0 && (
            <Pressable onPress={() => setQuery('')}>
              <Text style={s.clearText}>Limpar pesquisa</Text>
            </Pressable>
          )}
        </View>
      ) : (
        <ScrollView
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={s.resultsList}
        >
          {professionals.map(professional => (
            <View key={professional.id} style={s.card}>
              <View style={s.cardTop}>
                {professional.avatar_url ? <Image source={{uri:professional.avatar_url}} style={s.avatar}/> : <View style={s.avatar}>
                  <Ionicons name="person" size={21} color={theme.colors.blue} />
                </View>}
                <View style={s.nameBlock}>
                  <ClickableName name={professional.full_name} userId={professional.applicant_user_id} style={s.name}/>
                  <Text style={s.type}>{typeLabels[professional.professional_type]}</Text>
                </View>
                <View style={s.verified}>
                  <Ionicons name="checkmark-circle" size={13} color={theme.colors.success} />
                  <Text style={s.verifiedText}>Verificado</Text>
                </View>
              </View>

              <View style={s.specialtyPill}>
                <Ionicons name="medical-outline" size={14} color={theme.colors.blue} />
                <Text style={s.specialty}>{professional.specialty}</Text>
              </View>

              <View style={s.detail}>
                <Ionicons name="location-outline" size={15} color={theme.colors.muted} />
                <Text style={s.detailText}>
                  {professional.municipality}, {professional.province}
                </Text>
              </View>
              <View style={s.detail}>
                <Ionicons name="calendar-outline" size={15} color={theme.colors.muted} />
                <Text style={s.detailText}>{consultationLabels[professional.consultation_mode]}</Text>
              </View>

              {!!professional.about && <Text style={s.about}>{professional.about}</Text>}

              {!!(professional.public_phone || professional.public_whatsapp) && (
                <Pressable
                  style={s.contactButton}
                  onPress={() => contact(professional.public_phone, professional.public_whatsapp)}
                >
                  <Ionicons
                    name={professional.public_whatsapp ? 'logo-whatsapp' : 'call-outline'}
                    size={16}
                    color="white"
                  />
                  <Text style={s.contactText}>
                    {professional.public_whatsapp ? 'Contactar pelo WhatsApp' : 'Ligar'}
                  </Text>
                </Pressable>
              )}
            </View>
          ))}
        </ScrollView>
      )}

      <View style={s.footerNote}>
        <Ionicons name="shield-checkmark-outline" size={15} color={theme.colors.success} />
        <Text style={s.footerText}>Apenas profissionais validados são apresentados.</Text>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: theme.colors.background, paddingHorizontal: 20, paddingTop: 22 },
  headingRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 19 },
  eyebrow: { fontSize: 9, fontWeight: '900', letterSpacing: 1.4, color: theme.colors.blue, marginBottom: 5 },
  title: { fontSize: 25, fontWeight: '900', color: theme.colors.navy },
  subtitle: { fontSize: 11, lineHeight: 16, color: theme.colors.muted, marginTop: 5, maxWidth: 260 },
  headingIcon: { width: 49, height: 49, borderRadius: 16, backgroundColor: theme.colors.blueLight, alignItems: 'center', justifyContent: 'center', marginLeft: 12 },
  applyButton: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9, backgroundColor: theme.colors.blue, borderRadius: 12, paddingHorizontal: 13, marginBottom: 12 },
  applyButtonText: { color: 'white', fontSize: 11, fontWeight: '900', flex: 1 },
  searchBox: { height: 49, flexDirection: 'row', alignItems: 'center', gap: 9, backgroundColor: 'white', borderWidth: 1, borderColor: theme.colors.border, borderRadius: 14, paddingHorizontal: 13 },
  input: { flex: 1, color: theme.colors.text, fontSize: 12, paddingVertical: 10 },
  chips: { gap: 8, paddingVertical: 15, paddingRight: 20 },
  chip: { borderRadius: 30, borderWidth: 1, borderColor: theme.colors.border, backgroundColor: 'white', paddingHorizontal: 13, paddingVertical: 8 },
  chipActive: { backgroundColor: theme.colors.blue, borderColor: theme.colors.blue },
  chipText: { fontSize: 11, fontWeight: '700', color: theme.colors.muted },
  chipTextActive: { color: 'white' },
  resultHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  resultTitle: { fontSize: 14, fontWeight: '900', color: theme.colors.navy },
  resultCount: { fontSize: 10, color: theme.colors.muted },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 11 },
  helper: { fontSize: 11, color: theme.colors.muted },
  empty: { backgroundColor: 'white', borderWidth: 1, borderColor: theme.colors.border, borderRadius: 19, padding: 22, alignItems: 'center', marginTop: 12 },
  emptyIcon: { width: 58, height: 58, borderRadius: 19, backgroundColor: theme.colors.blueLight, alignItems: 'center', justifyContent: 'center', marginBottom: 13 },
  emptyTitle: { fontSize: 15, fontWeight: '900', color: theme.colors.navy, textAlign: 'center' },
  emptyText: { fontSize: 11, lineHeight: 18, textAlign: 'center', color: theme.colors.muted, marginTop: 8 },
  retry: { backgroundColor: theme.colors.blue, borderRadius: 11, paddingHorizontal: 17, paddingVertical: 10, marginTop: 15 },
  retryText: { color: 'white', fontSize: 11, fontWeight: '800' },
  clearText: { color: theme.colors.blue, fontSize: 11, fontWeight: '800', marginTop: 14 },
  resultsList: { paddingBottom: 24 },
  card: { backgroundColor: 'white', borderWidth: 1, borderColor: theme.colors.border, borderRadius: 17, padding: 14, marginBottom: 11 },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 11 },
  avatar: { width: 43, height: 43, borderRadius: 15, backgroundColor: theme.colors.blueLight, alignItems: 'center', justifyContent: 'center' },
  nameBlock: { flex: 1 },
  name: { fontSize: 13, fontWeight: '900', color: theme.colors.navy },
  type: { fontSize: 10, color: theme.colors.muted, marginTop: 3 },
  verified: { flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: '#EAF7F1', paddingHorizontal: 7, paddingVertical: 5, borderRadius: 20 },
  verifiedText: { fontSize: 9, fontWeight: '800', color: theme.colors.success },
  specialtyPill: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 6, backgroundColor: theme.colors.blueLight, borderRadius: 9, paddingHorizontal: 9, paddingVertical: 6, marginBottom: 5 },
  specialty: { fontSize: 10, fontWeight: '800', color: theme.colors.blue },
  detail: { flexDirection: 'row', alignItems: 'flex-start', gap: 7, marginTop: 7 },
  detailText: { flex: 1, fontSize: 10, lineHeight: 15, color: theme.colors.muted },
  about: { fontSize: 11, lineHeight: 17, color: theme.colors.text, marginTop: 10 },
  contactButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, backgroundColor: theme.colors.blue, borderRadius: 11, padding: 11, marginTop: 12 },
  contactText: { color: 'white', fontSize: 11, fontWeight: '900' },
  footerNote: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 10 },
  footerText: { fontSize: 9, color: theme.colors.muted },
});
