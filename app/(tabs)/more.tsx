import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '@/lib/supabase';
import { theme } from '@/constants/theme';

const items = [
  { title: 'Serviços de saúde', detail: 'Hospitais, clínicas e unidades', icon: 'medkit-outline', path: '/(tabs)/services' },
  { title: 'Profissionais', detail: 'Encontrar médicos e profissionais', icon: 'people-outline', path: '/(tabs)/professionals' },
  { title: 'Agenda e consultas', detail: 'Pedidos e acompanhamento', icon: 'calendar-outline', path: '/(tabs)/appointments' },
  { title: 'Pessoas e amizades', detail: 'Pesquisar membros e gerir pedidos', icon: 'person-add-outline', path: '/(tabs)/people' },
  { title: 'Planos e pagamentos', detail: 'Subscrições e activação manual', icon: 'card-outline', path: '/(tabs)/plans' },
  { title: 'Notificações', detail: 'Alertas e actualizações', icon: 'notifications-outline', path: '/(tabs)/notifications' },
  { title: 'Emergência', detail: 'Contactos e preferências de emergência', icon: 'alert-circle-outline', path: '/(tabs)/emergency-settings' },
  { title: 'Passaporte de saúde', detail: 'Os seus registos pessoais', icon: 'document-text-outline', path: '/(tabs)/health-passport' },
];

export default function MoreScreen() {
  const [isAdmin, setIsAdmin] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError,setLoadError]=useState('');
  useEffect(() => {
    let active = true;
    (async () => {
      if (!supabase) { if (active) setLoading(false); return; }
      try {
        const { data, error } = await supabase.functions.invoke('medlink-admin', { body: { action: 'whoami' } });
        if (active) { setIsAdmin(!error && data?.isAdmin === true); setLoadError(error?.message??data?.error??''); setLoading(false); }
      } catch(cause) {
        console.error('[MEDLINK more] whoami failed',cause);
        if(active){setLoadError(cause instanceof Error?cause.message:'Falha ao consultar permissões.');setLoading(false);}
      }
    })();
    return () => { active = false; };
  }, []);
  return <ScrollView style={s.page} contentContainerStyle={s.content}>
    <View style={s.header}>
      <Pressable onPress={() => router.back()} hitSlop={10}><Ionicons name="arrow-back" size={23} color={theme.colors.navy}/></Pressable>
      <View style={{flex:1}}><Text style={s.title}>Mais</Text><Text style={s.subtitle}>Serviços e ferramentas MEDLINK</Text></View>
    </View>
    {items.map(item => <Pressable key={item.title} style={s.item} onPress={() => router.push(item.path as any)}>
      <View style={s.icon}><Ionicons name={item.icon as any} size={22} color={theme.colors.blue}/></View>
      <View style={{flex:1}}><Text style={s.itemTitle}>{item.title}</Text><Text style={s.detail}>{item.detail}</Text></View>
      <Ionicons name="chevron-forward" size={18} color="#91A0B1"/>
    </Pressable>)}
    {loading ? <ActivityIndicator style={{marginTop:14}} color={theme.colors.blue}/> : loadError ? <Text style={s.error}>{'Não foi possível confirmar as permissões: '+loadError}</Text> : isAdmin ? <Pressable style={s.item} onPress={() => router.push('/(tabs)/admin' as any)}>
      <View style={s.icon}><Ionicons name="shield-checkmark-outline" size={22} color={theme.colors.blue}/></View>
      <View style={{flex:1}}><Text style={s.itemTitle}>Administração MEDLINK</Text><Text style={s.detail}>Painel restrito de gestão</Text></View>
      <Ionicons name="chevron-forward" size={18} color="#91A0B1"/>
    </Pressable> : null}
  </ScrollView>;
}
const s=StyleSheet.create({error:{fontSize:11,color:theme.colors.danger,marginTop:12},
 page:{flex:1,backgroundColor:theme.colors.background},content:{padding:16,paddingBottom:32},
 header:{flexDirection:'row',alignItems:'center',gap:13,marginBottom:18,paddingTop:8},
 title:{fontSize:23,fontWeight:'900',color:theme.colors.navy},subtitle:{fontSize:11,color:theme.colors.muted,marginTop:3},
 item:{backgroundColor:'white',borderWidth:1,borderColor:theme.colors.border,borderRadius:15,padding:12,marginBottom:9,flexDirection:'row',alignItems:'center',gap:12,minHeight:68},
 icon:{width:43,height:43,borderRadius:13,backgroundColor:theme.colors.blueLight,alignItems:'center',justifyContent:'center'},
 itemTitle:{fontSize:13,fontWeight:'900',color:theme.colors.navy},detail:{fontSize:10,color:theme.colors.muted,marginTop:4}
});
