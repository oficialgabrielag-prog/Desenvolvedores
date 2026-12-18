import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { theme } from '@/constants/theme';

const steps=[
 {icon:'people-outline' as const,title:'Encontre profissionais',body:'Consulte médicos, enfermeiros e outros profissionais com credenciais verificadas pela MEDLINK.'},
 {icon:'calendar-outline' as const,title:'Organize consultas',body:'Envie pedidos de consulta e acompanhe confirmações e actualizações.'},
 {icon:'chatbubbles-outline' as const,title:'Partilhe e peça apoio',body:'No Feed de Saúde pode publicar texto, comentar e receber ajuda de profissionais através de chat privado.'},
 {icon:'videocam-outline' as const,title:'Converse com segurança',body:'Use o MEDLINK Brain por texto ou autorize uma chamada. As chamadas com profissionais serão identificadas claramente.'},
 {icon:'language-outline' as const,title:'Escolha o seu idioma',body:'Configure o idioma preferido. A IA responde no idioma que conseguir compreender, com suporte em expansão para línguas nacionais.'},
];
export default function WelcomeGuide(){
 const [index,setIndex]=useState(0); const step=steps[index];
 return <View style={s.page}>
  <View style={s.top}><Text style={s.brand}>MEDLINK</Text><Text style={s.from}>from KONECTA</Text><Pressable onPress={()=>router.push('/(auth)/language')}><Text style={s.skip}>Idioma</Text></Pressable></View>
  <View style={s.content}>
   <View style={s.icon}><Ionicons name={step.icon} size={48} color={theme.colors.blue}/></View>
   <Text style={s.counter}>PASSO {index+1} DE {steps.length}</Text>
   <Text style={s.title}>{step.title}</Text>
   <Text style={s.body}>{step.body}</Text>
  </View>
  <View style={s.bottom}>
   <View style={s.dots}>{steps.map((_,i)=><View key={i} style={[s.dot,i===index&&s.dotActive]}/>)}</View>
   <Pressable style={s.primary} onPress={()=>index<steps.length-1?setIndex(index+1):router.replace('/(auth)/register')}><Text style={s.primaryText}>{index<steps.length-1?'Continuar':'Começar'}</Text><Ionicons name="arrow-forward" size={17} color="white"/></Pressable>
   <Pressable onPress={()=>router.replace('/(auth)/login')}><Text style={s.login}>Já tenho conta · Entrar</Text></Pressable>
  </View>
 </View>;
}
const s=StyleSheet.create({
 page:{flex:1,backgroundColor:theme.colors.background,padding:20,paddingTop:26,justifyContent:'space-between'},
 top:{flexDirection:'row',alignItems:'center'},brand:{fontSize:18,fontWeight:'900',letterSpacing:1.5,color:theme.colors.navy},from:{fontSize:10,fontWeight:'800',color:theme.colors.blue,marginLeft:7},skip:{marginLeft:'auto',fontSize:12,fontWeight:'800',color:theme.colors.blue},
 content:{alignItems:'center',paddingHorizontal:8},icon:{width:132,height:132,borderRadius:40,backgroundColor:'#E5F1FC',alignItems:'center',justifyContent:'center',marginBottom:28},
 counter:{fontSize:9,fontWeight:'900',letterSpacing:1.3,color:theme.colors.blue},title:{fontSize:26,lineHeight:33,fontWeight:'900',textAlign:'center',color:theme.colors.navy,marginTop:12},body:{fontSize:13,lineHeight:21,textAlign:'center',color:theme.colors.muted,marginTop:12},
 bottom:{gap:15},dots:{flexDirection:'row',justifyContent:'center',gap:7},dot:{width:7,height:7,borderRadius:4,backgroundColor:'#CFD9E4'},dotActive:{width:23,backgroundColor:theme.colors.blue},
 primary:{backgroundColor:theme.colors.blue,borderRadius:14,padding:16,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:8},primaryText:{color:'white',fontWeight:'900',fontSize:14},login:{textAlign:'center',fontSize:11,color:theme.colors.muted,paddingBottom:8}
});
