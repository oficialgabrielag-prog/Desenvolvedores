import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '@/lib/supabase';
import { theme } from '@/constants/theme';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export default function Home() {
  const insets = useSafeAreaInsets();
  const [first, setFirst] = useState('');
  useEffect(() => {
    supabase?.auth.getUser().then(({ data }) => {
      const fullName = data.user?.user_metadata?.full_name;
      if (typeof fullName === 'string') setFirst(fullName.trim().split(' ')[0]);
    });
  }, []);

  const quick = [
    { icon: 'chatbubbles-outline', title: 'Feed de Saúde', subtitle: 'Partilhar, comentar e receber apoio', path: '/(tabs)/feed' },
    { icon: 'sparkles-outline', title: 'MEDLINK AI', subtitle: 'Laboratório experimental de inteligência artificial', path: '/(tabs)/ai' },
    { icon: 'medkit-outline', title: 'Unidades de saúde', subtitle: 'Consultar hospitais e clínicas', path: '/(tabs)/services' },
    { icon: 'calendar-outline', title: 'Consultas', subtitle: 'Solicitar e acompanhar pedidos', path: '/(tabs)/appointments' },
    { icon: 'chatbubbles-outline', title: 'Mensagens', subtitle: 'Conversas privadas com profissionais e pacientes', path: '/(tabs)/messages' },
    { icon: 'people-outline', title: 'Pessoas e amizades', subtitle: 'Pesquisar membros e criar ligações', path: '/(tabs)/people' },
    { icon: 'card-outline', title: 'Planos e pagamentos', subtitle: 'Subscrições e activação manual', path: '/(tabs)/plans' },
    { icon: 'clipboard-outline', title: 'Painel do profissional', subtitle: 'Gerir pedidos de consulta (perfis verificados)', path: '/(tabs)/provider-appointments' },
  ] as const;

  return (
    <View style={[s.page, { paddingTop: insets.top + 12 }]}>
      <View style={s.header}>
        <View>
          <Text style={s.brand}>MEDLINK</Text>
          <Text style={s.small}>SAÚDE MAIS PERTO DE SI</Text>
        </View>
        <View style={{flexDirection:'row',alignItems:'center',gap:9}}>
          <Pressable style={s.avatar} onPress={() => router.push('/(tabs)/notifications' as any)} accessibilityRole="button" accessibilityLabel="Abrir notificações">
            <Ionicons name="notifications-outline" size={21} color={theme.colors.blue} />
          </Pressable>
          <Pressable style={s.avatar} onPress={() => router.push('/(tabs)/profile')}>
            <Ionicons name="person" size={21} color={theme.colors.blue} />
          </Pressable>
        </View>
      </View>
      <Text style={s.hello}>Olá{first ? ', ' + first : ''} 👋</Text>
      <Text style={s.caption}>Como podemos cuidar melhor de si hoje?</Text>
      <Pressable style={s.alert} onPress={() => router.push('/(tabs)/emergency-settings' as any)}>
        <Ionicons name="alert-circle" size={27} color="white" />
        <View style={{ flex: 1 }}>
          <Text style={s.alertTitle}>Precisa de ajuda urgente?</Text>
          <Text style={s.alertSub}>Procure assistência presencial imediata</Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color="white" />
      </Pressable>
      <View style={s.section}><Text style={s.sectionTitle}>Acesso rápido</Text></View>
      {quick.map(item => (
        <Pressable key={item.title} onPress={() => router.push(item.path as any)} style={s.card}>
          <View style={s.icon}><Ionicons name={item.icon} size={22} color={theme.colors.blue} /></View>
          <View style={{ flex: 1 }}>
            <Text style={s.cardTitle}>{item.title}</Text>
            <Text style={s.cardSub}>{item.subtitle}</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color="#91A0B1" />
        </Pressable>
      ))}
      <View style={s.privacy}>
        <Ionicons name="shield-checkmark-outline" size={18} color={theme.colors.success} />
        <Text style={s.privacyText}>Os seus dados são privados. Partilhe-os apenas com o seu consentimento.</Text>
      </View>
      <Text style={s.disclaimer}>O MEDLINK não fornece diagnóstico nem substitui profissionais de saúde.</Text>
    </View>
  );
}

const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: theme.colors.background, paddingHorizontal: 21, paddingTop: 20 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  brand: { fontSize: 20, fontWeight: '900', letterSpacing: 1.5, color: theme.colors.navy },
  small: { fontSize: 8, letterSpacing: 1, color: theme.colors.muted, fontWeight: '800' },
  avatar: { width: 42, height: 42, borderRadius: 15, backgroundColor: 'white', borderWidth: 1, borderColor: theme.colors.border, alignItems: 'center', justifyContent: 'center' },
  hello: { fontSize: 25, fontWeight: '900', color: theme.colors.navy, marginTop: 29 },
  caption: { fontSize: 13, color: theme.colors.muted, marginTop: 5, marginBottom: 20 },
  alert: { backgroundColor: '#C64B54', borderRadius: 18, padding: 15, flexDirection: 'row', alignItems: 'center', gap: 11 },
  alertTitle: { fontSize: 14, fontWeight: '900', color: 'white' },
  alertSub: { fontSize: 10, color: '#FFE8EA', marginTop: 4 },
  section: { marginTop: 27, marginBottom: 13 },
  sectionTitle: { fontSize: 17, fontWeight: '900', color: theme.colors.navy },
  card: { backgroundColor: 'white', borderWidth: 1, borderColor: theme.colors.border, borderRadius: 17, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 10 },
  icon: { width: 45, height: 45, borderRadius: 15, backgroundColor: theme.colors.blueLight, alignItems: 'center', justifyContent: 'center' },
  cardTitle: { fontSize: 13, fontWeight: '900', color: theme.colors.text },
  cardSub: { fontSize: 11, color: theme.colors.muted, marginTop: 3 },
  privacy: { flexDirection: 'row', alignItems: 'center', gap: 9, backgroundColor: '#E8F6F1', borderRadius: 14, padding: 13, marginTop: 9 },
  privacyText: { fontSize: 10, color: '#3F7568', flex: 1 },
  disclaimer: { fontSize: 9, color: '#9AA7B5', textAlign: 'center', marginTop: 17 },
});
