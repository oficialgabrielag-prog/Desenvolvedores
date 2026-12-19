import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '@/lib/supabase';
import { theme } from '@/constants/theme';
import CrossPlatformRecommendations from '@/components/CrossPlatformRecommendations';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

type Post = { id: string; author_id: string; content: string; created_at: string };
type Comment = { id: string; post_id: string; author_id: string; parent_comment_id: string | null; content: string; created_at: string };

export default function HealthFeed() {
  const insets = useSafeAreaInsets();
  const [posts, setPosts] = useState<Post[]>([]);
  const [names, setNames] = useState<Record<string, string>>({});
  const [comments, setComments] = useState<Record<string, Comment[]>>({});
  const [expanded, setExpanded] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [shareToKonecta, setShareToKonecta] = useState(false);
  const [commentDraft, setCommentDraft] = useState('');
  const [replyTo, setReplyTo] = useState<Comment | null>(null);
  const [userId, setUserId] = useState('');
  const [isProfessional, setIsProfessional] = useState(false);
  const [loading, setLoading] = useState(true);
  const [posting, setPosting] = useState(false);

  const load = useCallback(async () => {
    if (!supabase) { setLoading(false); return; }
    const { data: auth } = await supabase.auth.getUser();
    if (!auth.user) { setLoading(false); return; }
    setUserId(auth.user.id);
    const [postResult, proResult] = await Promise.all([
      supabase.from('health_feed_posts').select('id,author_id,content,created_at').eq('moderation_status','visible').order('created_at', { ascending: false }).limit(50),
      supabase.from('health_professionals').select('id').eq('applicant_user_id', auth.user.id).eq('status', 'active').not('verified_at', 'is', null).limit(1),
    ]);
    if (postResult.error) {
      Alert.alert('Feed indisponível', 'Não foi possível carregar as publicações. Tente novamente.');
      setPosts([]);
    } else {
      const rows = (postResult.data ?? []) as Post[];
      setPosts(rows);
      const ids = [...new Set(rows.map(row => row.author_id))];
      if (ids.length) {
        const { data: resolved } = await supabase.functions.invoke('medlink-social', { body: { action: 'resolve_profiles', user_ids: ids } });
        setNames(resolved?.names ?? {});
      }
    }
    setIsProfessional(Boolean(proResult.data?.length));
    setLoading(false);
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function publish() {
    const content = draft.trim();
    if (!supabase || !content || posting) return;
    if (content.length > 2000) return Alert.alert('Texto demasiado longo', 'O limite é de 2.000 caracteres.');
    setPosting(true);
    const { error } = await supabase.from('health_feed_posts').insert({ author_id: userId, content, share_to_konecta: shareToKonecta });
    setPosting(false);
    if (error) return Alert.alert('Não foi possível publicar', 'Verifique a ligação e tente novamente.');
    setDraft('');
    setShareToKonecta(false);
    await load();
  }

  async function openComments(postId: string) {
    if (expanded === postId) { setExpanded(null); setReplyTo(null); return; }
    setExpanded(postId);
    if (!supabase) return;
    const { data, error } = await supabase.from('health_feed_comments').select('id,post_id,author_id,parent_comment_id,content,created_at').eq('post_id', postId).order('created_at', { ascending: true }).limit(100);
    if (error) return Alert.alert('Comentários', 'Não foi possível carregar os comentários.');
    const rows = (data ?? []) as Comment[];
    setComments(current => ({ ...current, [postId]: rows }));
    const ids = [...new Set(rows.map(row => row.author_id))];
    if (ids.length) {
      const { data: resolved } = await supabase.functions.invoke('medlink-social', { body: { action: 'resolve_profiles', user_ids: ids } });
      setNames(current => ({ ...current, ...(resolved?.names ?? {}) }));
    }
  }

  async function sendComment(postId: string) {
    const content = commentDraft.trim();
    if (!supabase || !content || !userId) return;
    const { data: createdComment, error } = await supabase.from('health_feed_comments').insert({
      post_id: postId, author_id: userId, parent_comment_id: replyTo?.id ?? null, content,
    }).select('id').single();
    if (error) return Alert.alert('Não foi possível comentar', 'Tente novamente.');
    if (createdComment?.id) void supabase.functions.invoke('medlink-notify-event', { body: { action: 'feed_comment', comment_id: createdComment.id } });
    setCommentDraft('');
    setReplyTo(null);
    const { data } = await supabase.from('health_feed_comments').select('id,post_id,author_id,parent_comment_id,content,created_at').eq('post_id', postId).order('created_at', { ascending: true }).limit(100);
    const rows = (data ?? []) as Comment[];
    setComments(current => ({ ...current, [postId]: rows }));
    const ids = [...new Set(rows.map(row => row.author_id))];
    if (ids.length) {
      const { data: profiles } = await supabase.from('profiles').select('id,full_name').in('id', ids);
      setNames(current => ({ ...current, ...Object.fromEntries((profiles ?? []).map((p: any) => [p.id, p.full_name || 'Utilizador MEDLINK'])) }));
    }
  }

  function openPostMenu(post: Post) {
    if (post.author_id === userId) {
      Alert.alert('Opções da publicação', 'O que pretende fazer?', [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Eliminar publicação', style: 'destructive', onPress: () => Alert.alert('Confirmar eliminação', 'Esta publicação será removida do Feed.', [
          { text: 'Cancelar', style: 'cancel' },
          { text: 'Eliminar', style: 'destructive', onPress: async () => {
            if (!supabase) return;
            const { error } = await supabase.from('health_feed_posts').delete().eq('id', post.id).eq('author_id', userId);
            if (error) return Alert.alert('Não foi possível eliminar', 'Tente novamente.');
            setPosts(current => current.filter(item => item.id !== post.id));
          } },
        ]) },
      ]);
      return;
    }
    Alert.alert('Opções da publicação', 'Pode denunciar esta publicação à equipa MEDLINK.', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Denunciar publicação', style: 'destructive', onPress: async () => {
        if (!supabase) return;
        const { data, error } = await supabase.functions.invoke('medlink-social', { body: { action: 'report_post', post_id: post.id, reason: 'Conteúdo inadequado' } });
        if (error || data?.error) return Alert.alert('Denúncia não enviada', data?.error ?? 'Tente novamente.');
        Alert.alert('Denúncia enviada', 'A equipa MEDLINK poderá rever esta publicação.');
      } },
    ]);
  }

  async function helpPatient(post: Post) {
    if (!supabase || !isProfessional || post.author_id === userId) return;
    const { data: existing } = await supabase.from('health_private_conversations').select('id').eq('patient_id', post.author_id).eq('professional_user_id', userId).eq('source_post_id', post.id).maybeSingle();
    let conversationId = existing?.id;
    if (!conversationId) {
      const { data, error } = await supabase.from('health_private_conversations').insert({
        patient_id: post.author_id, professional_user_id: userId, source_post_id: post.id,
      }).select('id').single();
      if (error || !data) return Alert.alert('Não foi possível iniciar', 'Apenas profissionais verificados podem abrir uma conversa privada de apoio.');
      conversationId = data.id;
    }
    router.push({ pathname: '/chat/[conversationId]', params: { conversationId } } as any);
  }

  return (
    <View style={[s.page,{paddingTop:insets.top+8}]}>
      <View style={s.header}>
        <View style={{ flex: 1 }}>
          <Text style={s.eyebrow}>COMUNIDADE MEDLINK</Text>
          <Text style={s.title}>Feed de Saúde</Text>
          <Text style={s.subtitle}>Partilhe dúvidas e informação com respeito pela privacidade.</Text>
        </View>
        <View style={s.headerIcon}><Ionicons name="people-outline" size={23} color={theme.colors.blue} /></View>
      </View>
      <View style={s.composer}>
        <TextInput value={draft} onChangeText={setDraft} multiline maxLength={2000} placeholder="O que gostaria de partilhar? (apenas texto)" placeholderTextColor="#91A0B1" style={s.input}/>
        <Pressable onPress={() => setShareToKonecta(value => !value)} accessibilityRole="checkbox" accessibilityState={{ checked: shareToKonecta }} style={s.shareToggle}>
          <Ionicons name={shareToKonecta ? 'checkbox' : 'square-outline'} size={20} color={theme.colors.blue}/>
          <View style={{ flex: 1 }}>
            <Text style={s.shareTitle}>Recomendar também na KONECTA</Text>
            <Text style={s.shareHint}>O texto e o teu nome público poderão aparecer na KONECTA. Confirma que é informação geral, sem sintomas, diagnósticos, exames ou dados pessoais.</Text>
          </View>
        </Pressable>
        <View style={s.composerFooter}>
          <Text style={s.helper}>{draft.length}/2000 · Não inclua dados pessoais ou exames identificáveis.</Text>
          <Pressable disabled={!draft.trim() || posting} onPress={publish} style={[s.publish, (!draft.trim() || posting) && { opacity: 0.5 }]}>
            {posting ? <ActivityIndicator color="white" size="small"/> : <Ionicons name="send" size={17} color="white"/>}
            <Text style={s.publishText}>Publicar</Text>
          </Pressable>
        </View>
      </View>
      <CrossPlatformRecommendations />
      {loading ? <View style={s.center}><ActivityIndicator size="large" color={theme.colors.blue}/><Text style={s.helper}>A carregar o feed…</Text></View> : (
        <ScrollView contentContainerStyle={s.list} showsVerticalScrollIndicator={false}>
          {posts.length === 0 ? <View style={s.empty}><Ionicons name="chatbubbles-outline" size={34} color={theme.colors.blue}/><Text style={s.emptyTitle}>Ainda não há publicações</Text><Text style={s.helper}>Seja a primeira pessoa a partilhar uma mensagem.</Text></View> : posts.map(post => {
            const postComments = comments[post.id] ?? [];
            return <View key={post.id} style={s.post}>
              <View style={s.postHead}>
                <View style={s.avatar}><Ionicons name="person" size={18} color={theme.colors.blue}/></View>
                <View style={{ flex: 1 }}>
                  <Text style={s.author}>{names[post.author_id] ?? 'Utilizador MEDLINK'}</Text>
                  <Text style={s.date}>{new Date(post.created_at).toLocaleString('pt-AO')}</Text>
                </View>
                <Pressable onPress={() => openPostMenu(post)} hitSlop={10} accessibilityRole="button" accessibilityLabel="Opções da publicação"><Ionicons name="ellipsis-horizontal" size={20} color="#94A3B8"/></Pressable>
              </View>
              <Text style={s.postText}>{post.content}</Text>
              <View style={s.actions}>
                <Pressable onPress={() => void openComments(post.id)} style={s.action}><Ionicons name="chatbubble-ellipses-outline" size={17} color={theme.colors.blue}/><Text style={s.actionText}>Comentar</Text></Pressable>
                {isProfessional && post.author_id !== userId && <Pressable onPress={() => void helpPatient(post)} style={[s.action,s.help]}><Ionicons name="medkit-outline" size={17} color="white"/><Text style={[s.actionText,{color:'white'}]}>Ajudar paciente</Text></Pressable>}
              </View>
              {expanded === post.id && <View style={s.comments}>
                {postComments.map(comment => <View key={comment.id} style={[s.comment, comment.parent_comment_id && { marginLeft: 22 }]}>
                  <Text style={s.commentAuthor}>{names[comment.author_id] ?? 'Utilizador MEDLINK'}</Text>
                  <Text style={s.commentText}>{comment.content}</Text>
                  <Pressable onPress={() => setReplyTo(comment)}><Text style={s.reply}>Responder</Text></Pressable>
                </View>)}
                {!!replyTo && <Text style={s.replying}>A responder a {names[replyTo.author_id] ?? 'utilizador'} · <Text onPress={() => setReplyTo(null)} style={s.reply}>Cancelar</Text></Text>}
                <View style={s.commentComposer}>
                  <TextInput value={commentDraft} onChangeText={setCommentDraft} placeholder="Escreva um comentário…" placeholderTextColor="#91A0B1" style={s.commentInput}/>
                  <Pressable onPress={() => void sendComment(post.id)} disabled={!commentDraft.trim()}><Ionicons name="send" size={20} color={theme.colors.blue}/></Pressable>
                </View>
              </View>}
            </View>;
          })}
        </ScrollView>
      )}
    </View>
  );
}

const s=StyleSheet.create({
  page:{flex:1,backgroundColor:theme.colors.background,paddingTop:18},
  header:{paddingHorizontal:18,paddingBottom:13,flexDirection:'row',alignItems:'center',gap:12},
  eyebrow:{fontSize:9,fontWeight:'900',letterSpacing:1,color:theme.colors.blue},
  title:{fontSize:23,fontWeight:'900',color:theme.colors.navy,marginTop:3},
  subtitle:{fontSize:11,color:theme.colors.muted,marginTop:3,lineHeight:16},
  headerIcon:{width:44,height:44,borderRadius:14,backgroundColor:'white',alignItems:'center',justifyContent:'center',borderWidth:1,borderColor:theme.colors.border},
  composer:{backgroundColor:'white',borderWidth:1,borderColor:theme.colors.border,borderRadius:17,marginHorizontal:16,padding:12,marginBottom:12},
  input:{minHeight:64,maxHeight:130,textAlignVertical:'top',fontSize:13,color:theme.colors.text},
  composerFooter:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8},
  shareToggle:{flexDirection:'row',alignItems:'flex-start',gap:9,paddingVertical:9},
  shareTitle:{fontSize:11,fontWeight:'900',color:theme.colors.navy},
  shareHint:{fontSize:9,color:theme.colors.muted,lineHeight:14,marginTop:3},
  helper:{fontSize:10,color:theme.colors.muted,flex:1,lineHeight:15},
  publish:{backgroundColor:theme.colors.blue,borderRadius:11,paddingHorizontal:13,paddingVertical:10,flexDirection:'row',alignItems:'center',gap:6},
  publishText:{color:'white',fontWeight:'800',fontSize:11},
  list:{paddingHorizontal:15,paddingBottom:28},
  post:{backgroundColor:'white',borderRadius:17,borderWidth:1,borderColor:theme.colors.border,padding:14,marginBottom:11},
  postHead:{flexDirection:'row',alignItems:'center',gap:10},
  avatar:{width:37,height:37,borderRadius:13,backgroundColor:theme.colors.blueLight,alignItems:'center',justifyContent:'center'},
  author:{fontSize:12,fontWeight:'900',color:theme.colors.navy},
  date:{fontSize:9,color:theme.colors.muted,marginTop:3},
  postText:{fontSize:13,lineHeight:20,color:theme.colors.text,marginTop:13},
  actions:{flexDirection:'row',alignItems:'center',gap:10,borderTopWidth:1,borderTopColor:'#EDF1F5',paddingTop:11,marginTop:13,flexWrap:'wrap'},
  action:{flexDirection:'row',alignItems:'center',gap:6,paddingVertical:5,paddingHorizontal:7},
  actionText:{fontSize:11,fontWeight:'800',color:theme.colors.blue},
  help:{backgroundColor:theme.colors.blue,borderRadius:10,paddingHorizontal:10,paddingVertical:8},
  comments:{borderTopWidth:1,borderTopColor:'#EDF1F5',marginTop:10,paddingTop:10},
  comment:{backgroundColor:'#F5F8FC',borderRadius:11,padding:10,marginBottom:7},
  commentAuthor:{fontSize:10,fontWeight:'900',color:theme.colors.navy},
  commentText:{fontSize:12,color:theme.colors.text,marginTop:4,lineHeight:17},
  reply:{fontSize:10,color:theme.colors.blue,fontWeight:'900',marginTop:6},
  replying:{fontSize:10,color:theme.colors.muted,marginBottom:7},
  commentComposer:{flexDirection:'row',alignItems:'center',gap:9,borderWidth:1,borderColor:theme.colors.border,borderRadius:12,paddingHorizontal:11},
  commentInput:{flex:1,minHeight:42,fontSize:12,color:theme.colors.text},
  center:{flex:1,alignItems:'center',justifyContent:'center',gap:9},
  empty:{alignItems:'center',padding:30,gap:9,backgroundColor:'white',borderRadius:16,marginTop:12},
  emptyTitle:{fontSize:15,fontWeight:'900',color:theme.colors.navy},
});
