import { useEffect, useState } from 'react';
import { Image, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { theme } from '@/constants/theme';

type Recommendation = {
  post_id: string;
  body: string | null;
  created_at: string;
  author_name: string;
  author_avatar_url: string | null;
  origin_url: string;
};

const KONECTA_URL = 'https://rrczdshxyuamtomuswmv.supabase.co';
const KONECTA_PUBLIC_KEY = 'sb_publishable_Nx4PQ563h6fBFBxA7wgmxw_lm59fL8w';

export default function CrossPlatformRecommendations() {
  const [items, setItems] = useState<Recommendation[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const response = await fetch(KONECTA_URL + '/rest/v1/rpc/konecta_cross_recommendations', {
          method: 'POST',
          headers: {
            apikey: KONECTA_PUBLIC_KEY,
            Authorization: 'Bearer ' + KONECTA_PUBLIC_KEY,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ p_limit: 8 }),
        });
        if (!response.ok) throw new Error('Recommendations unavailable');
        const data = await response.json();
        if (active) setItems(Array.isArray(data) ? data : []);
      } catch (error) {
        console.warn('[MEDLINK KONECTA recommendations]', error);
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => { active = false; };
  }, []);

  if (loading && !items.length) return null;
  if (!items.length) return null;

  return (
    <View style={s.section}>
      <View style={s.heading}>
        <View style={s.headingCopy}>
          <Text style={s.title}>Da comunidade KONECTA</Text>
          <Text style={s.subtitle}>Publicações públicas autorizadas pelos autores</Text>
        </View>
        <View style={s.badge}><Text style={s.badgeText}>KONECTA</Text></View>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.row}>
        {items.map(item => (
          <Pressable key={item.post_id} onPress={() => Linking.openURL(item.origin_url || 'https://konectaangola.online').catch(() => undefined)} style={s.card}>
            <View style={s.authorRow}>
              {item.author_avatar_url ? <Image source={{ uri: item.author_avatar_url }} style={s.avatar} /> : <View style={s.avatarFallback}><Ionicons name="person" size={13} color={theme.colors.blue}/></View>}
              <Text numberOfLines={1} style={s.author}>{item.author_name || 'Membro KONECTA'}</Text>
              <Ionicons name="open-outline" size={14} color={theme.colors.blue}/>
            </View>
            <Text numberOfLines={4} style={s.content}>{item.body || 'Publicação partilhada na KONECTA.'}</Text>
            <Text style={s.open}>Abrir publicação original ›</Text>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  section: { marginHorizontal: 15, marginBottom: 12, paddingVertical: 13, backgroundColor: '#FFFFFF', borderRadius: 16, borderWidth: 1, borderColor: theme.colors.border },
  heading: { paddingHorizontal: 13, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  headingCopy: { flex: 1 },
  title: { fontSize: 14, fontWeight: '900', color: theme.colors.navy },
  subtitle: { fontSize: 10, color: theme.colors.muted, marginTop: 3 },
  badge: { backgroundColor: theme.colors.blueLight, paddingHorizontal: 9, paddingVertical: 5, borderRadius: 10 },
  badgeText: { color: theme.colors.blue, fontSize: 9, fontWeight: '900' },
  row: { paddingHorizontal: 10, gap: 9 },
  card: { width: 245, minHeight: 126, backgroundColor: '#F7FAFF', borderWidth: 1, borderColor: theme.colors.border, borderRadius: 13, padding: 11, justifyContent: 'space-between' },
  authorRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  avatar: { width: 24, height: 24, borderRadius: 12 },
  avatarFallback: { width: 24, height: 24, borderRadius: 12, backgroundColor: theme.colors.blueLight, alignItems: 'center', justifyContent: 'center' },
  author: { flex: 1, fontSize: 10, fontWeight: '900', color: theme.colors.navy },
  content: { fontSize: 12, lineHeight: 18, color: theme.colors.text, marginTop: 9 },
  open: { fontSize: 10, fontWeight: '900', color: theme.colors.blue, marginTop: 9 },
});
