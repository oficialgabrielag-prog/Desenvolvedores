import { router } from 'expo-router';
import { StyleSheet, Text, View, Pressable } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { theme } from '@/constants/theme';
export default function Welcome() {
  return <SafeAreaView style={s.safe}>
    <View style={s.brand}>
      <View style={s.logo}><Ionicons name="medical" size={29} color="white" /></View>
      <Text style={s.word}>MEDLINK</Text>
      <Text style={s.from}>from KONECTA</Text>
      <Text style={s.tag}>SAÚDE MAIS PERTO DE SI</Text>
    </View>
    <View style={s.art}><View style={s.circle}><Ionicons name="heart" size={58} color="white" /></View><View style={s.float}><Ionicons name="shield-checkmark" size={25} color={theme.colors.success}/></View></View>
    <View style={s.panel}>
      <Text style={s.kicker}>CUIDADOS DE SAÚDE, MAIS PERTO</Text>
      <Text style={s.title}>A sua saúde merece atenção em cada passo.</Text>
      <Text style={s.body}>Encontre profissionais, organize consultas, converse com a comunidade e receba orientação em vários idiomas.</Text>
      <Pressable style={s.primary} onPress={() => router.push('/(auth)/guide')}><Text style={s.primaryText}>Conhecer o MEDLINK  →</Text></Pressable>
      <Pressable style={s.language} onPress={() => router.push('/(auth)/language')}><Ionicons name="language-outline" size={17} color={theme.colors.blue}/><Text style={s.languageText}>Escolher idioma</Text></Pressable>
      <Text style={s.secondary} onPress={() => router.push('/(auth)/register')}>Criar conta  ·  <Text style={{color:theme.colors.blue,fontWeight:'900'}}>Já tenho conta</Text></Text>
      <Text style={s.foot}>MEDLINK Angola · Informação e acesso à saúde</Text>
    </View>
  </SafeAreaView>;
}
const s=StyleSheet.create({
 safe:{flex:1,backgroundColor:theme.colors.background,justifyContent:'space-between'},
 brand:{paddingTop:18,alignItems:'center'},
 logo:{width:58,height:58,borderRadius:19,backgroundColor:theme.colors.blue,alignItems:'center',justifyContent:'center'},
 word:{fontSize:22,fontWeight:'900',letterSpacing:2,color:theme.colors.navy,marginTop:8},
 from:{fontSize:11,fontWeight:'800',letterSpacing:1.1,color:theme.colors.blue,marginTop:2},
 tag:{fontSize:8,fontWeight:'800',letterSpacing:1.4,color:theme.colors.muted,marginTop:4},
 art:{height:185,alignItems:'center',justifyContent:'center'},
 circle:{width:145,height:145,borderRadius:73,backgroundColor:theme.colors.blue,alignItems:'center',justifyContent:'center',elevation:8},
 float:{position:'absolute',right:'19%',bottom:10,width:54,height:54,borderRadius:18,backgroundColor:'white',alignItems:'center',justifyContent:'center',elevation:5},
 panel:{backgroundColor:'white',borderTopLeftRadius:30,borderTopRightRadius:30,paddingHorizontal:24,paddingTop:24,paddingBottom:18},
 kicker:{color:theme.colors.blue,fontSize:9,fontWeight:'900',letterSpacing:1.4,marginBottom:9},
 title:{fontSize:26,lineHeight:33,fontWeight:'900',color:theme.colors.navy},
 body:{fontSize:12,lineHeight:19,color:theme.colors.muted,marginTop:9,marginBottom:15},
 primary:{backgroundColor:theme.colors.blue,borderRadius:14,padding:15,alignItems:'center'},
 primaryText:{color:'white',fontSize:14,fontWeight:'900'},
 language:{flexDirection:'row',alignItems:'center',justifyContent:'center',gap:7,padding:12,marginTop:5},
 languageText:{color:theme.colors.blue,fontSize:12,fontWeight:'800'},
 secondary:{textAlign:'center',color:theme.colors.muted,fontSize:12,marginTop:7},
 foot:{textAlign:'center',fontSize:9,color:'#9AA8B7',marginTop:15}
});
