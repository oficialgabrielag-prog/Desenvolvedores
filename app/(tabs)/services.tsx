import { useCallback, useEffect, useState } from 'react';
import { router } from 'expo-router';
import { ActivityIndicator, Linking, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '@/lib/supabase';
import { theme } from '@/constants/theme';

type Facility = {
  id: string;
  name: string;
  facility_type: 'hospital' | 'clinic' | 'pharmacy' | 'laboratory';
  province: string;
  municipality: string;
  address: string | null;
  phone: string | null;
  whatsapp: string | null;
  opening_hours: string | null;
  description: string | null;
};

const categories = [
  { label: 'Todos', value: 'all' },
  { label: 'Hospitais', value: 'hospital' },
  { label: 'Clínicas', value: 'clinic' },
  { label: 'Farmácias', value: 'pharmacy' },
  { label: 'Laboratórios', value: 'laboratory' },
] as const;

const typeLabels: Record<Facility['facility_type'], string> = {
  hospital: 'Hospital',
  clinic: 'Clínica',
  pharmacy: 'Farmácia',
  laboratory: 'Laboratório',
};

export default function Services() {
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<string>('all');
  const [facilities, setFacilities] = useState<Facility[]>([]);
  const [loading, setLoading] = useState(true);
  const [searched, setSearched] = useState(false);
  const [error, setError] = useState('');

  const loadFacilities = useCallback(async () => {
    if (!supabase) {
      setError('A ligação ao directório ainda não está configurada.');
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    let request = supabase
      .from('health_facilities')
      .select('id,name,facility_type,province,municipality,address,phone,whatsapp,opening_hours,description')
      .eq('status', 'active')
      .not('verified_at', 'is', null)
      .order('name', { ascending: true })
      .limit(60);

    if (selected !== 'all') request = request.eq('facility_type', selected);
    const term = query.trim().replace(/[,%()]/g, ' ').replace(/\s+/g, ' ').slice(0, 80);
    if (term) {
      const pattern = `%${term}%`;
      request = request.or(`name.ilike.${pattern},province.ilike.${pattern},municipality.ilike.${pattern},address.ilike.${pattern}`);
    }

    const { data, error: requestError } = await request;
    if (requestError) {
      setError('Não foi possível carregar o directório. Verifique a ligação e tente novamente.');
      setFacilities([]);
    } else {
      setFacilities((data ?? []) as Facility[]);
      setSearched(true);
    }
    setLoading(false);
  }, [query, selected]);

  useEffect(() => {
    loadFacilities();
  }, [loadFacilities]);

  function contact(phone: string | null, whatsapp: string | null) {
    const value = whatsapp || phone;
    if (!value) return;
    const digits = value.replace(/[^+0-9]/g, '');
    const url = whatsapp
      ? `https://wa.me/${digits.replace(/^\+/, '')}`
      : `tel:${digits}`;
    Linking.openURL(url).catch(() => setError('Não foi possível abrir a aplicação de contacto.'));
  }

  return (
    <View style={s.page}>
      <View style={s.headingRow}>
        <View style={{ flex: 1 }}>
          <Text style={s.eyebrow}>REDE DE SAÚDE</Text>
          <Text style={s.title}>Serviços de saúde</Text>
          <Text style={s.subtitle}>Encontre unidades de saúde verificadas em Angola.</Text>
        </View>
        <View style={s.headingIcon}><Ionicons name="medkit" size={23} color={theme.colors.blue} /></View>
      </View>

      <Pressable style={s.applyButton} onPress={() => router.push('/apply?kind=facility')}>
        <Ionicons name="business-outline" size={17} color="white" />
        <Text style={s.applyButtonText}>Represento uma unidade — candidatar</Text>
        <Ionicons name="arrow-forward" size={16} color="white" />
      </Pressable>

      <View style={s.searchBox}>
        <Ionicons name="search" size={19} color="#8B9BAE" />
        <TextInput
          value={query}
          onChangeText={setQuery}
          onSubmitEditing={loadFacilities}
          returnKeyType="search"
          placeholder="Nome, município ou província"
          placeholderTextColor="#9AA8B7"
          style={s.input}
        />
        {query.length > 0 && <Pressable onPress={() => setQuery('')} hitSlop={10}><Ionicons name="close-circle" size={19} color="#9AA8B7" /></Pressable>}
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chips}>
        {categories.map(item => (
          <Pressable key={item.value} onPress={() => setSelected(item.value)} style={[s.chip, selected === item.value && s.chipActive]}>
            <Text style={[s.chipText, selected === item.value && s.chipTextActive]}>{item.label}</Text>
          </Pressable>
        ))}
      </ScrollView>

      <View style={s.resultHeader}>
        <Text style={s.resultTitle}>{loading ? 'A procurar…' : 'Unidades de saúde'}</Text>
        {!loading && <Text style={s.resultCount}>{facilities.length} resultado(s)</Text>}
      </View>

      {loading ? (
        <View style={s.center}><ActivityIndicator size="large" color={theme.colors.blue} /><Text style={s.helper}>A carregar unidades verificadas…</Text></View>
      ) : error ? (
        <View style={s.empty}>
          <Ionicons name="cloud-offline-outline" size={34} color={theme.colors.muted} />
          <Text style={s.emptyTitle}>Directório indisponível</Text>
          <Text style={s.emptyText}>{error}</Text>
          <Pressable style={s.retry} onPress={loadFacilities}><Text style={s.retryText}>Tentar novamente</Text></Pressable>
        </View>
      ) : facilities.length === 0 ? (
        <View style={s.empty}>
          <View style={s.emptyIcon}><Ionicons name="location-outline" size={29} color={theme.colors.blue} /></View>
          <Text style={s.emptyTitle}>{query.trim() ? 'Nenhum resultado encontrado' : 'Estamos a preparar o directório'}</Text>
          <Text style={s.emptyText}>{query.trim() ? 'Experimente outro nome, município ou categoria.' : 'As unidades serão apresentadas depois de os seus dados serem confirmados pela equipa MEDLINK. Não mostramos contactos ou moradas por confirmar.'}</Text>
          {query.trim().length > 0 && <Pressable onPress={() => setQuery('')}><Text style={s.clearText}>Limpar pesquisa</Text></Pressable>}
        </View>
      ) : (
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 24 }}>
          {facilities.map(facility => (
            <View key={facility.id} style={s.facilityCard}>
              <View style={s.facilityTop}>
                <View style={s.facilityIcon}><Ionicons name="medkit-outline" size={22} color={theme.colors.blue} /></View>
                <View style={{ flex: 1 }}>
                  <Text style={s.facilityName}>{facility.name}</Text>
                  <Text style={s.facilityType}>{typeLabels[facility.facility_type]}</Text>
                </View>
                <View style={s.verified}><Ionicons name="checkmark-circle" size={13} color={theme.colors.success} /><Text style={s.verifiedText}>Verificado</Text></View>
              </View>
              <View style={s.detail}><Ionicons name="location-outline" size={15} color={theme.colors.muted} /><Text style={s.detailText}>{facility.municipality}, {facility.province}{facility.address ? ` · ${facility.address}` : ''}</Text></View>
              {!!facility.opening_hours && <View style={s.detail}><Ionicons name="time-outline" size={15} color={theme.colors.muted} /><Text style={s.detailText}>{facility.opening_hours}</Text></View>}
              {!!facility.description && <Text style={s.description}>{facility.description}</Text>}
              {!!(facility.phone || facility.whatsapp) && <Pressable style={s.contactButton} onPress={() => contact(facility.phone, facility.whatsapp)}><Ionicons name="call-outline" size={16} color="white" /><Text style={s.contactText}>{facility.whatsapp ? 'Contactar pelo WhatsApp' : 'Ligar'}</Text></Pressable>}
            </View>
          ))}
        </ScrollView>
      )}
      <View style={s.footerNote}><Ionicons name="shield-checkmark-outline" size={15} color={theme.colors.success} /><Text style={s.footerText}>Apenas unidades verificadas são apresentadas.</Text></View>
    </View>
  );
}

const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: theme.colors.background, paddingHorizontal: 20, paddingTop: 22 },
  headingRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 19 },
  eyebrow: { fontSize: 9, fontWeight: '900', letterSpacing: 1.5, color: theme.colors.blue, marginBottom: 5 },
  title: { fontSize: 24, fontWeight: '900', color: theme.colors.navy },
  subtitle: { fontSize: 11, lineHeight: 16, color: theme.colors.muted, marginTop: 5 },
  headingIcon: { width: 48, height: 48, borderRadius: 16, backgroundColor: theme.colors.blueLight, alignItems: 'center', justifyContent: 'center', marginLeft: 12 },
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
  facilityCard: { backgroundColor: 'white', borderWidth: 1, borderColor: theme.colors.border, borderRadius: 17, padding: 14, marginBottom: 11 },
  facilityTop: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 11 },
  facilityIcon: { width: 42, height: 42, borderRadius: 14, backgroundColor: theme.colors.blueLight, alignItems: 'center', justifyContent: 'center' },
  facilityName: { fontSize: 13, fontWeight: '900', color: theme.colors.navy },
  facilityType: { fontSize: 10, color: theme.colors.muted, marginTop: 3 },
  verified: { flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: '#EAF7F1', paddingHorizontal: 7, paddingVertical: 5, borderRadius: 20 },
  verifiedText: { fontSize: 9, fontWeight: '800', color: theme.colors.success },
  detail: { flexDirection: 'row', alignItems: 'flex-start', gap: 7, marginTop: 6 },
  detailText: { flex: 1, fontSize: 10, lineHeight: 15, color: theme.colors.muted },
  description: { fontSize: 11, lineHeight: 17, color: theme.colors.text, marginTop: 9 },
  contactButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, backgroundColor: theme.colors.blue, borderRadius: 11, padding: 11, marginTop: 12 },
  contactText: { color: 'white', fontSize: 11, fontWeight: '900' },
  footerNote: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 10 },
  footerText: { fontSize: 9, color: theme.colors.muted },
});
