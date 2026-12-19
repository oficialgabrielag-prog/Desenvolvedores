import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Image, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '@/lib/supabase';
import { theme } from '@/constants/theme';
import { ClickableName } from '@/components/ClickableName';

type Conversation = { id:string; patient_id:string; professional_user_id:string; created_at:string };
type Item = { id:string; userId:string; name:string; avatar_url:string|null; preview:string; date:string; conversationId:string };

export default function MessagesInbox(){
 const [items,setItems]=useState<Item[]>([]);
 const [loading,setLoading]=useState(true);
 const [refreshing,setRefreshing]=useState(false);
 const [error,setError]=useState('');
 const load=useCallback(async()=>{
  if(!supabase){setError('Servidor MEDLINK indisponível.');setLoading(false);return;}
  const {data:auth}=await supabase.auth.getUser();
  if(!auth.user){setError('Inicie sessão para consultar as suas mensagens.');setLoading(false);return;}
  const userId=auth.user.id;
  const {data:rows,error:queryError}=await supabase.from('health_private_conversations')
   .select('id,patient_id,professional_user_id,created_at')
   .or('patient_id.eq.'+userId+',professional_user_id.eq.'+userId)
   .order('created_at',{ascending:false}).limit(100);
  if(queryError){setError('Não foi possível carregar as conversas. Verifique a ligação e as permissões da sua conta.');setLoading(false);return;}
  const conversations=(rows??[]) as Conversation[];
  const otherIds=[...new Set(conversations.map(conversation=>conversation.patient_id===userId?conversation.professional_user_id:conversation.patient_id))];
  const {data:resolved}=await supabase.functions.invoke('medlink-social',{body:{action:'resolve_profiles',user_ids:otherIds}});
  const mapped=await Promise.all(conversations.map(async conversation=>{
   const otherId=conversation.patient_id===userId?conversation.professional_user_id:conversation.patient_id;
   const {data:latest}=await supabase!.from('health_private_messages').select('content,created_at').eq('conversation_id',conversation.id).order('created_at',{ascending:false}).limit(1).maybeSingle();
   return {id:conversation.id,userId:otherId,name:resolved?.names?.[otherId]||'Membro MEDLINK',avatar_url:resolved?.avatars?.[otherId]||null,preview:latest?.content||'Conversa iniciada. Envie uma mensagem.',date:latest?.created_at||conversation.created_at||'',conversationId:conversation.id};
  }));
  mapped.sort((a,b)=>new Date(b.date||0).getTime()-new Date(a.date||0).getTime());
  setItems(mapped);setError('');setLoading(false);
 },[]);
 useEffect(()=>{void load();},[load]);
 useEffect(()=>{
  if(!supabase)return;
  const channel=supabase.channel('medlink-inbox-live')
   .on('postgres_changes',{event:'*',schema:'public',table:'health_private_messages'},()=>{void load();})
   .subscribe();
  return()=>{void supabase?.removeChannel(channel);};
 },[load]);
 async function refresh(){setRefreshing(true);await load();setRefreshing(false);}
 return <View style={s.page}>
  <View style={s.header}><Text style={s.title}>Mensagens</Text><Pressable onPress={()=>void refresh()}><Ionicons name="refresh" size={22} color={theme.colors.blue}/></Pressable></View>
  {loading?<View style={s.center}><ActivityIndicator size="large" color={theme.colors.blue}/><Text style={s.muted}>A carregar conversas…</Text></View>:error?<View style={s.center}><Ionicons name="alert-circle-outline" size={32} color={theme.colors.danger}/><Text style={s.error}>{error}</Text><Pressable onPress={()=>{setLoading(true);void load();}} style={s.retry}><Text style={s.retryText}>Tentar novamente</Text></Pressable></View>:
  <ScrollView refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={theme.colors.blue}/>} contentContainerStyle={s.list}>
   {items.length===0?<View style={s.empty}><Ionicons name="chatbubbles-outline" size={42} color="#9AAABD"/><Text style={s.emptyTitle}>Ainda não tem mensagens</Text><Text style={s.muted}>As conversas privadas com profissionais e pacientes aparecerão aqui.</Text><Pressable onPress={()=>router.push('/(tabs)/professionals' as any)} style={s.explore}><Text style={s.exploreText}>Encontrar profissionais</Text></Pressable></View>:
   items.map(item=><Pressable key={item.id} onPress={()=>router.push({pathname:'/chat/[conversationId]',params:{conversationId:item.conversationId}} as any)} style={s.row}>
    {item.avatar_url?<Image source={{uri:item.avatar_url}} style={s.avatar}/>:<View style={s.avatar}><Ionicons name="person" size={21} color={theme.colors.blue}/></View>}<View style={s.body}><ClickableName name={item.name} userId={item.userId} style={s.name}/><Text style={s.preview} numberOfLines={2}>{item.preview}</Text></View><View style={s.trailing}><Text style={s.date}>{item.date?new Date(item.date).toLocaleDateString('pt-AO') : ''}</Text><Ionicons name="chevron-forward" size={17} color="#9AAABD"/></View>
   </Pressable>)}
  </ScrollView>}
 </View>;
}
const s=StyleSheet.create({page:{flex:1,backgroundColor:theme.colors.background,paddingTop:22},header:{paddingHorizontal:20,paddingBottom:15,flexDirection:'row',alignItems:'center',justifyContent:'space-between',borderBottomWidth:1,borderColor:theme.colors.border},title:{fontSize:24,fontWeight:'900',color:theme.colors.navy},list:{padding:14,gap:9},row:{backgroundColor:'white',borderWidth:1,borderColor:theme.colors.border,borderRadius:16,padding:12,flexDirection:'row',alignItems:'center',gap:11},avatar:{width:46,height:46,borderRadius:16,backgroundColor:theme.colors.blueLight,alignItems:'center',justifyContent:'center'},body:{flex:1,gap:4},name:{fontSize:14,fontWeight:'900',color:theme.colors.text},preview:{fontSize:11,color:theme.colors.muted,lineHeight:16},trailing:{alignItems:'flex-end',gap:5},date:{fontSize:9,color:theme.colors.muted},center:{flex:1,alignItems:'center',justifyContent:'center',padding:25,gap:10},muted:{fontSize:12,color:theme.colors.muted,textAlign:'center'},error:{fontSize:12,color:theme.colors.danger,textAlign:'center',lineHeight:18},retry:{backgroundColor:theme.colors.blue,borderRadius:12,paddingHorizontal:18,paddingVertical:11},retryText:{color:'white',fontWeight:'800'},empty:{flex:1,minHeight:350,alignItems:'center',justifyContent:'center',gap:10,padding:24},emptyTitle:{fontSize:17,fontWeight:'900',color:theme.colors.navy},explore:{backgroundColor:theme.colors.blue,borderRadius:13,paddingHorizontal:18,paddingVertical:12,marginTop:9},exploreText:{color:'white',fontWeight:'800'}});
