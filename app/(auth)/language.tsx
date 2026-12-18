import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { theme } from '@/constants/theme';

const languages = [
  { code:'pt-AO', name:'Português (Angola)', native:'Português', flag:'🇦🇴' },
  { code:'en', name:'English', native:'English', flag:'🇬🇧' },
  { code:'fr', name:'Français', native:'Français', flag:'🇫🇷' },
  { code:'es', name:'Español', native:'Español', flag:'🇪🇸' },
  { code:'de', name:'Deutsch', native:'Deutsch', flag:'🇩🇪' },
  { code:'it', name:'Italiano', native:'Italiano', flag:'🇮🇹' },
  { code:'ar', name:'العربية', native:'العربية', flag:'🇸🇦' },
  { code:'zh', name:'中文 (Mandarim)', native:'中文', flag:'🇨🇳' },
  { code:'umb', name:'Umbundu', native:'Umbundu', flag:'🇦🇴' },
  { code:'kmb', name:'Kimbundu', native:'Kimbundu', flag:'🇦🇴' },
  { code:'kg', name:'Kikongo', native:'Kikongo', flag:'🇦🇴' },
  { code:'cjk', name:'Cokwe', native:'Cokwe', flag:'🇦🇴' },
  { code:'ny', name:'Nyaneka', native:'Nyaneka', flag:'🇦🇴' },
  { code:'ng', name:'Nganguela', native:'Nganguela', flag:'🇦🇴' },
];
export default function LanguagePicker() {
  const [selected,setSelected]=useState('pt-AO');
  useEffect(()=>{AsyncStorage.getItem('medlink-language').then(value=>{if(value && languages.some(item=>item.code===value))setSelected(value);}).catch(()=>undefined);},[]);
  const [saving,setSaving]=useState(false);
  async function save() {
    setSaving(true);
    try {
      await AsyncStorage.setItem('medlink-language',selected);
      router.back();
    } catch {
      Alert.alert('Não foi possível guardar','Tente escolher o idioma novamente.');
    } finally { setSaving(false); }
  }
  return <View style={s.page}>
    <View style={s.header}><Pressable onPress={()=>router.back()} style={s.back}><Ionicons name="arrow-back" size={22} color={theme.colors.navy}/></Pressable><View><Text style={s.title}>Escolher idioma</Text><Text style={s.sub}>Idioma preferido para a experiência MEDLINK</Text></View></View>
    <ScrollView contentContainerStyle={s.list}>
      {languages.map(item=><Pressable key={item.code} onPress={()=>setSelected(item.code)} style={[s.item,selected===item.code&&s.active]}>
        <Text style={s.flag}>{item.flag}</Text><View style={{flex:1}}><Text style={s.name}>{item.name}</Text><Text style={s.native}>{item.native}</Text></View>
        <Ionicons name={selected===item.code?'radio-button-on':'radio-button-off'} size={21} color={selected===item.code?theme.colors.blue:'#9AA8B7'}/>
      </Pressable>)}
      <Text style={s.note}>O idioma escolhido será enviado ao MEDLINK Brain como preferência de resposta. Português, inglês, francês e espanhol são as opções internacionais prioritárias. A resposta falada também depende de o agente LiveKit e o motor de voz suportarem o idioma. As línguas nacionais angolanas podem ter qualidade variável.</Text>
    </ScrollView>
    <Pressable onPress={save} disabled={saving} style={s.save}><Text style={s.saveText}>{saving?'A guardar…':'Guardar idioma'}</Text></Pressable>
  </View>;
}
const s=StyleSheet.create({
 page:{flex:1,backgroundColor:theme.colors.background,paddingTop:20},
 header:{flexDirection:'row',alignItems:'center',gap:12,paddingHorizontal:17,paddingBottom:14},
 back:{width:40,height:40,borderRadius:13,backgroundColor:'white',alignItems:'center',justifyContent:'center'},
 title:{fontSize:20,fontWeight:'900',color:theme.colors.navy},sub:{fontSize:10,color:theme.colors.muted,marginTop:3},
 list:{padding:16,gap:8},item:{flexDirection:'row',alignItems:'center',gap:12,padding:13,backgroundColor:'white',borderRadius:14,borderWidth:1,borderColor:theme.colors.border},
 active:{borderColor:theme.colors.blue,backgroundColor:'#F1F7FE'},flag:{fontSize:22},name:{fontSize:13,fontWeight:'800',color:theme.colors.text},native:{fontSize:10,color:theme.colors.muted,marginTop:3},
 note:{fontSize:10,lineHeight:16,color:theme.colors.muted,marginTop:9,paddingHorizontal:3},
 save:{margin:16,marginTop:0,backgroundColor:theme.colors.blue,padding:15,borderRadius:14,alignItems:'center'},saveText:{fontSize:13,fontWeight:'900',color:'white'}
});
