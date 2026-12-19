import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { supabase } from '@/lib/supabase';
import { theme } from '@/constants/theme';
import { LinkifiedText } from '@/components/LinkifiedText';

type PublicProfile = { id: string; name: string; avatar_url?: string | null; role?: string | null; bio?: string | null; province?: string | null; municipality?: string | null };
type Relation = { id: string; user_id: string; name: string; created_at: string };

export default function PublicProfileScreen() {
  const insets = useSafeAreaInsets();
  const { userId } = useLocalSearchParams<{ userId: string }>();
  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [friendState, setFriendState] = useState<'none' | 'incoming' | 'outgoing' | 'accepted'>('none');
  const [incomingRequestId, setIncomingRequestId] = useState('');
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!supabase || !userId) { setError('Perfil indisponível.'); setLoading(false); return; }
    setLoading(true);
    setError('');
    try {
      const [{ data: result, error: profileError }, { data: social, error: socialError }] = await Promise.all([
        supabase.functions.invoke('medlink-social', { body: { action: 'get_public_profile', user_id: userId } }),
        supabase.functions.invoke('medlink-social', { body: { action: 'resolve_social' } }),
      ]);
      if (profileError || result?.error || !result?.profile) throw new Error(result?.error ?? profileError?.message ?? 'Não foi possível carregar o perfil.');
      setProfile(result.profile as PublicProfile);
      if (!socialError && social) {
        const friend = (social.friends ?? []).find((item: Relation) => item.user_id === userId);
        const outgoing = (social.outgoing ?? []).find((item: Relation) => item.user_id === userId);
        const incoming = (social.incoming ?? []).find((item: Relation) => item.user_id === userId);
        setFriendState(friend ? 'accepted' : outgoing ? 'outgoing' : incoming ? 'incoming' : 'none');
        setIncomingRequestId(incoming?.id ?? '');
      }
    } catch (cause) {
      console.error('[MEDLINK public profile] load failed', cause);
      setError(cause instanceof Error ? cause.message : 'Não foi possível carregar o perfil.');
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => { void load(); }, [load]);

  async function act(action: 'send_friend_request' | 'respond_friend_request' | 'start_friend_chat') {
    if (!supabase || !userId) return;
    setWorking(true);
    const body = action === 'respond_friend_request'
      ? { action, request_id: incomingRequestId, decision: 'accepted' }
      : { action, user_id: userId };
    const { data, error: requestError } = await supabase.functions.invoke('medlink-social', { body });
    setWorking(false);
    if (requestError || data?.error) {
      Alert.alert('Não foi possível concluir', data?.error ?? requestError?.message ?? 'Tente novamente.');
      return;
    }
    if (action === 'start_friend_chat' && data?.conversation_id) {
      router.push({ pathname: '/chat/[conversationId]', params: { conversationId: data.conversation_id } } as any);
      return;
    }
    await load();
    if (action === 'send_friend_request') Alert.alert('Pedido enviado', 'O pedido de amizade foi enviado.');
    if (action === 'respond_friend_request') Alert.alert('Amizade confirmada', 'Já podem conversar pelo MEDLINK.');
  }

  function goBack() {
    if (router.canGoBack()) router.back();
    else router.replace('/(tabs)/people' as any);
  }

  if (loading) return <View style={[s.center,{paddingTop:insets.top+10}]}><ActivityIndicator size="large" color={theme.colors.blue}/><Text style={s.muted}>A carregar perfil público…</Text></View>;

  return <View style={[s.page,{paddingTop:insets.top+8}]}>
    <View style={s.header}>
      <Pressable onPress={goBack} hitSlop={10}><Ionicons name="arrow-back" size={23} color={theme.colors.navy}/></Pressable>
      <Text style={s.headerTitle}>Perfil público</Text>
      <Pressable onPress={()=>void load()}><Ionicons name="refresh" size={21} color={theme.colors.blue}/></Pressable>
    </View>
    {error ? <View style={s.empty}><Ionicons name="alert-circle-outline" size={28} color={theme.colors.danger}/><Text style={s.error}>{error}</Text><Pressable onPress={()=>void load()} style={s.primary}><Text style={s.primaryText}>Tentar novamente</Text></Pressable></View> : profile ? <ScrollView contentContainerStyle={s.content}>
      <View style={s.card}>
        {profile.avatar_url ? <Image source={{uri:profile.avatar_url}} style={s.avatarImage}/> : <View style={s.avatar}><Ionicons name="person" size={38} color={theme.colors.blue}/></View>}
        <Text style={s.name}>{profile.name}</Text>
        {!!profile.role && <Text style={s.role}>{profile.role}</Text>}
        {!!(profile.municipality || profile.province) && <Text style={s.location}>{[profile.municipality,profile.province].filter(Boolean).join(' · ')}</Text>}
        {!!profile.bio && <LinkifiedText style={s.bio}>{profile.bio}</LinkifiedText>}
        {friendState==='accepted' ? <Pressable disabled={working} onPress={()=>void act('start_friend_chat')} style={s.primary}><Ionicons name="chatbubble-outline" size={17} color="white"/><Text style={s.primaryText}>Enviar mensagem</Text></Pressable>
        : friendState==='incoming' ? <Pressable disabled={working} onPress={()=>void act('respond_friend_request')} style={s.primary}><Ionicons name="checkmark-circle-outline" size={17} color="white"/><Text style={s.primaryText}>Aceitar pedido de amizade</Text></Pressable>
        : friendState==='outgoing' ? <View style={s.pending}><Ionicons name="time-outline" size={17} color={theme.colors.blue}/><Text style={s.pendingText}>Pedido de amizade enviado</Text></View>
        : <Pressable disabled={working} onPress={()=>void act('send_friend_request')} style={s.primary}>{working?<ActivityIndicator color="white"/>:<><Ionicons name="person-add-outline" size={17} color="white"/><Text style={s.primaryText}>Adicionar aos amigos</Text></>}</Pressable>}
      </View>
      <View style={s.privacy}><Ionicons name="shield-checkmark-outline" size={17} color={theme.colors.success}/><Text style={s.privacyText}>Este perfil mostra apenas os dados públicos partilhados pelo próprio membro.</Text></View>
    </ScrollView> : null}
  </View>;
}

const s=StyleSheet.create({
  page:{flex:1,backgroundColor:theme.colors.background},
  header:{minHeight:54,flexDirection:'row',alignItems:'center',gap:14,paddingHorizontal:18,backgroundColor:'white',borderBottomWidth:1,borderBottomColor:theme.colors.border},
  headerTitle:{flex:1,fontSize:18,fontWeight:'900',color:theme.colors.navy},
  content:{padding:18,paddingBottom:36},
  card:{backgroundColor:'white',borderWidth:1,borderColor:theme.colors.border,borderRadius:20,padding:22,alignItems:'center'},
  avatar:{width:92,height:92,borderRadius:30,backgroundColor:theme.colors.blueLight,alignItems:'center',justifyContent:'center'},
  avatarImage:{width:92,height:92,borderRadius:30,backgroundColor:theme.colors.blueLight},
  name:{fontSize:21,fontWeight:'900',color:theme.colors.navy,marginTop:14,textAlign:'center'},
  role:{fontSize:12,fontWeight:'800',color:theme.colors.blue,marginTop:5},
  location:{fontSize:11,color:theme.colors.muted,marginTop:5},
  bio:{fontSize:13,lineHeight:20,color:theme.colors.text,textAlign:'center',marginTop:16},
  primary:{backgroundColor:theme.colors.blue,borderRadius:13,paddingHorizontal:18,paddingVertical:13,marginTop:20,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:8},
  primaryText:{fontSize:12,fontWeight:'900',color:'white'},
  pending:{marginTop:20,backgroundColor:'#EAF3FB',borderRadius:13,paddingHorizontal:16,paddingVertical:12,flexDirection:'row',alignItems:'center',gap:8},
  pendingText:{fontSize:11,fontWeight:'800',color:theme.colors.blue},
  privacy:{marginTop:14,padding:13,backgroundColor:'white',borderRadius:12,flexDirection:'row',gap:8,alignItems:'flex-start'},
  privacyText:{flex:1,fontSize:10,lineHeight:15,color:theme.colors.muted},
  empty:{flex:1,alignItems:'center',justifyContent:'center',padding:25,gap:12},
  error:{fontSize:12,color:theme.colors.danger,textAlign:'center'},
  center:{flex:1,alignItems:'center',justifyContent:'center',gap:10},
  muted:{fontSize:11,color:theme.colors.muted},
});
