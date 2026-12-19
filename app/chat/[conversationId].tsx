import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '@/lib/supabase';
import { theme } from '@/constants/theme';
import { ClickableName } from '@/components/ClickableName';
import { LinkifiedText } from '@/components/LinkifiedText';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

type Message = { id: string; conversation_id: string; sender_id: string; content: string; created_at: string };

export default function PrivatePatientChat() {
  const insets = useSafeAreaInsets();
  const { conversationId } = useLocalSearchParams<{ conversationId: string }>();
  const [userId, setUserId] = useState('');
  const [recipientName, setRecipientName] = useState('MEDLINK');
  const [recipientId, setRecipientId] = useState('');
  const [recipientAvatar, setRecipientAvatar] = useState('');
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);

  const load = useCallback(async () => {
    if (!supabase || !conversationId) { setLoading(false); return; }
    const { data: auth } = await supabase.auth.getUser();
    if (!auth.user) { setLoading(false); return; }
    setUserId(auth.user.id);
    const { data: conversation, error: conversationError } = await supabase.from('health_private_conversations')
      .select('id,patient_id,professional_user_id').eq('id', conversationId).maybeSingle();
    if (conversationError || !conversation) { setLoading(false); Alert.alert('Conversa indisponível', 'Não tem acesso a esta conversa privada.'); return; }
    const recipientId = conversation.patient_id === auth.user.id ? conversation.professional_user_id : conversation.patient_id;
    setRecipientId(recipientId);
    const { data: resolved } = await supabase.functions.invoke('medlink-social', { body: { action: 'resolve_profiles', user_ids: [recipientId] } });
    setRecipientName(resolved?.names?.[recipientId] || 'Membro MEDLINK');
    setRecipientAvatar(resolved?.avatars?.[recipientId] || '');
    const { data, error } = await supabase.from('health_private_messages').select('id,conversation_id,sender_id,content,created_at')
      .eq('conversation_id', conversationId).order('created_at', { ascending: true }).limit(200);
    if (error) Alert.alert('Chat indisponível', 'Não foi possível carregar as mensagens.');
    setMessages((data ?? []) as Message[]);
    setLoading(false);
  }, [conversationId]);

  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    const client = supabase;
    if (!client || !conversationId) return;
    const channel = client.channel('private-chat-' + conversationId)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'health_private_messages', filter: 'conversation_id=eq.' + conversationId }, payload => {
        const incoming = payload.new as Message;
        setMessages(current => current.some(item => item.id === incoming.id) ? current : [...current, incoming]);
      }).subscribe();
    return () => { void client.removeChannel(channel); };
  }, [conversationId]);

  async function send() {
    const content = draft.trim();
    if (!supabase || !content || sending || !conversationId) return;
    if (content.length > 4000) return Alert.alert('Mensagem longa', 'O limite é de 4.000 caracteres.');
    setSending(true);
    const { data, error } = await supabase.from('health_private_messages').insert({
      conversation_id: conversationId, sender_id: userId, content,
    }).select('id,conversation_id,sender_id,content,created_at').single();
    setSending(false);
    if (error || !data) return Alert.alert('Mensagem não enviada', 'Verifique a ligação e tente novamente.');
    setMessages(current => [...current, data as Message]);
    setDraft('');
    void supabase.functions.invoke('medlink-notify-event', { body: { action: 'chat_message', conversation_id: conversationId, message_id: data.id } });
  }

  return (
    <KeyboardAvoidingView style={s.page} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={[s.header,{paddingTop:insets.top+9}]}>
        <Pressable onPress={() => router.back()} style={s.back}><Ionicons name="arrow-back" size={22} color={theme.colors.navy}/></Pressable>
        {recipientAvatar ? <Image source={{uri:recipientAvatar}} style={s.avatar}/> : <View style={s.avatar}><Ionicons name="person" size={19} color={theme.colors.blue}/></View>}
        <View style={{flex:1}}><ClickableName name={recipientName} userId={recipientId} style={s.name}/><Text style={s.status}>Chat privado · MEDLINK</Text></View>
        <Pressable onPress={() => router.push({pathname:'/call/[conversationId]',params:{conversationId,mode:'voice'}} as any)} style={s.call}><Ionicons name="call-outline" size={21} color={theme.colors.blue}/></Pressable>
        <Pressable onPress={() => router.push({pathname:'/call/[conversationId]',params:{conversationId,mode:'video'}} as any)} style={s.call}><Ionicons name="videocam-outline" size={22} color={theme.colors.blue}/></Pressable>
      </View>
      {loading ? <View style={s.center}><ActivityIndicator color={theme.colors.blue}/></View> : <ScrollView style={s.messages} contentContainerStyle={s.messageList}>
        {messages.length===0 ? <Text style={s.empty}>Esta é uma conversa privada. Envie a primeira mensagem.</Text> : messages.map(message => <View key={message.id} style={[s.bubble,message.sender_id===userId?s.mine:s.theirs]}><LinkifiedText style={[s.messageText,message.sender_id===userId?s.mineText:s.theirText]} linkStyle={message.sender_id===userId?{color:'#DCEBFA'}:undefined}>{message.content}</LinkifiedText><Text style={[s.time,message.sender_id===userId?s.mineTime:s.theirTime]}>{new Date(message.created_at).toLocaleTimeString('pt-AO',{hour:'2-digit',minute:'2-digit'})}</Text></View>)}
      </ScrollView>}
      <View style={s.composer}>
        <TextInput value={draft} onChangeText={setDraft} placeholder="Escreva uma mensagem…" placeholderTextColor="#91A0B1" style={s.input} multiline maxLength={4000}/>
        <Pressable disabled={!draft.trim()||sending} onPress={send} style={[s.send,(!draft.trim()||sending)&&{opacity:.45}]}><Ionicons name="arrow-up" size={21} color="white"/></Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}
const s=StyleSheet.create({
 page:{flex:1,backgroundColor:'#F6F9FC'},
 header:{minHeight:72,paddingHorizontal:12,paddingTop:9,paddingBottom:9,backgroundColor:'white',borderBottomWidth:1,borderBottomColor:theme.colors.border,flexDirection:'row',alignItems:'center',gap:9},
 back:{width:32,height:42,alignItems:'center',justifyContent:'center'},
 avatar:{width:38,height:38,borderRadius:14,backgroundColor:theme.colors.blueLight,alignItems:'center',justifyContent:'center'},
 name:{fontSize:13,fontWeight:'900',color:theme.colors.navy},status:{fontSize:9,color:theme.colors.muted,marginTop:3},
 call:{width:39,height:39,borderRadius:13,backgroundColor:'#EFF6FD',alignItems:'center',justifyContent:'center'},
 messages:{flex:1},messageList:{padding:15,gap:9,flexGrow:1,justifyContent:'flex-end'},
 bubble:{maxWidth:'80%',flexShrink:1,borderRadius:16,paddingHorizontal:13,paddingVertical:10},
 mine:{alignSelf:'flex-end',backgroundColor:theme.colors.blue,borderBottomRightRadius:5},
 theirs:{alignSelf:'flex-start',backgroundColor:'white',borderWidth:1,borderColor:theme.colors.border,borderBottomLeftRadius:5},
 messageText:{fontSize:13,lineHeight:19,flexShrink:1},mineText:{color:'white'},theirText:{color:theme.colors.text},
 time:{fontSize:8,marginTop:5,alignSelf:'flex-end'},mineTime:{color:'#DCEBFA'},theirTime:{color:theme.colors.muted},
 empty:{alignSelf:'center',marginTop:30,color:theme.colors.muted,fontSize:12},
 composer:{minHeight:62,paddingHorizontal:12,paddingVertical:8,backgroundColor:'white',borderTopWidth:1,borderTopColor:theme.colors.border,flexDirection:'row',alignItems:'center',gap:9},
 input:{flex:1,minHeight:42,maxHeight:100,borderRadius:13,backgroundColor:'#F2F6FA',paddingHorizontal:13,paddingVertical:10,fontSize:13,color:theme.colors.text},
 send:{width:42,height:42,borderRadius:14,backgroundColor:theme.colors.blue,alignItems:'center',justifyContent:'center'},
 center:{flex:1,alignItems:'center',justifyContent:'center'},
});
