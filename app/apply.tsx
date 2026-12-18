import { useMemo, useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useLocalSearchParams, router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '@/lib/supabase';
import { theme } from '@/constants/theme';

type Kind = 'professional' | 'facility';
type Field = { key: string; label: string; placeholder: string; required?: boolean; multiline?: boolean };
const professionalFields: Field[] = [
 {key:'full_name',label:'Nome completo',placeholder:'Nome conforme documento',required:true},
 {key:'professional_type',label:'Categoria profissional',placeholder:'doctor, nurse, dentist, pharmacist, psychologist, physiotherapist, midwife ou other',required:true},
 {key:'specialty',label:'Especialidade',placeholder:'Ex.: Medicina geral',required:true},
 {key:'province',label:'Província',placeholder:'Província onde trabalha',required:true},
 {key:'municipality',label:'Município',placeholder:'Município',required:true},
 {key:'credential_type',label:'Tipo de credencial',placeholder:'Ex.: Cédula profissional',required:true},
 {key:'registration_number',label:'Número de registo',placeholder:'Número constante na credencial'},
 {key:'phone',label:'Telefone público',placeholder:'+244 ...'},
 {key:'whatsapp',label:'WhatsApp público',placeholder:'+244 ...'},
 {key:'consultation_mode',label:'Modalidade de atendimento',placeholder:'in_person, online ou both',required:true},
 {key:'about',label:'Apresentação',placeholder:'Experiência e informação profissional',multiline:true},
];
const facilityFields: Field[] = [
 {key:'name',label:'Nome da unidade',placeholder:'Nome oficial',required:true},
 {key:'facility_type',label:'Tipo de unidade',placeholder:'hospital, clinic, pharmacy ou laboratory',required:true},
 {key:'province',label:'Província',placeholder:'Província',required:true},
 {key:'municipality',label:'Município',placeholder:'Município',required:true},
 {key:'address',label:'Endereço',placeholder:'Morada completa'},
 {key:'phone',label:'Telefone',placeholder:'+244 ...'},
 {key:'whatsapp',label:'WhatsApp',placeholder:'+244 ...'},
 {key:'opening_hours',label:'Horário de funcionamento',placeholder:'Ex.: Segunda a sexta, 08h–17h'},
 {key:'credential_type',label:'Documento de autorização',placeholder:'Alvará sanitário, licença ou registo',required:true},
 {key:'registration_number',label:'Número de registo',placeholder:'Número do documento'},
 {key:'description',label:'Descrição',placeholder:'Serviços prestados',multiline:true},
];
export default function ApplyScreen(){
 const params=useLocalSearchParams<{kind?:string}>();
 const kind:Kind=params.kind==='facility'?'facility':'professional';
 const fields=useMemo(()=>kind==='facility'?facilityFields:professionalFields,[kind]);
 const [values,setValues]=useState<Record<string,string>>({});
 const [busy,setBusy]=useState(false);
 const [applicationId,setApplicationId]=useState('');
 const title=kind==='facility'?'Registar unidade de saúde':'Candidatura profissional';
 const update=(key:string,value:string)=>setValues(current=>({...current,[key]:value}));
 async function submit(){
  if(!supabase){Alert.alert('MEDLINK','A ligação segura ao servidor não está configurada.');return;}
  const missing=fields.find(field=>field.required&&!(values[field.key]||'').trim());
  if(missing){Alert.alert('Campos obrigatórios',`Preencha: ${missing.label}.`);return;}
  if(kind==='professional'&&!['doctor','nurse','dentist','pharmacist','psychologist','physiotherapist','midwife','other'].includes((values.professional_type||'').trim())){Alert.alert('Categoria inválida','Use um dos códigos indicados no campo Categoria profissional.');return;}
  if(kind==='professional'&&!['in_person','online','both'].includes((values.consultation_mode||'').trim())){Alert.alert('Modalidade inválida','Use in_person, online ou both.');return;}
  if(kind==='facility'&&!['hospital','clinic','pharmacy','laboratory'].includes((values.facility_type||'').trim())){Alert.alert('Tipo inválido','Use hospital, clinic, pharmacy ou laboratory.');return;}
  setBusy(true);
  const action=kind==='facility'?'submit_facility_application':'submit_professional_application';
  const {data,error}=await supabase.functions.invoke('medlink-applications',{body:{action,...values}});
  setBusy(false);
  if(error||!data?.success){Alert.alert('Não foi possível enviar',data?.error||error?.message||'Tente novamente.');return;}
  setApplicationId(String(data.application_id||''));
 }
 return <KeyboardAvoidingView style={s.page} behavior={Platform.OS==='ios'?'padding':undefined}>
  <View style={s.header}>
   <Pressable onPress={()=>router.back()} style={s.back}><Ionicons name="arrow-back" size={21} color={theme.colors.navy}/></Pressable>
   <View style={{flex:1}}><Text style={s.eyebrow}>MEDLINK · CREDENCIAÇÃO</Text><Text style={s.title}>{title}</Text></View>
  </View>
  {applicationId? <View style={s.success}>
   <Ionicons name="checkmark-circle" size={48} color={theme.colors.success}/>
   <Text style={s.successTitle}>Candidatura registada</Text>
   <Text style={s.body}>A candidatura foi criada com estado pendente. Para ser analisada e publicada, ainda é necessário anexar o documento de credenciação.</Text>
   <Text selectable style={s.reference}>Referência: {applicationId}</Text>
   <Pressable style={s.primary} onPress={()=>router.replace('/(tabs)/profile')}><Text style={s.primaryText}>Voltar ao perfil</Text></Pressable>
  </View>:<ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
   <Text style={s.intro}>Preencha os dados exactamente como constam nos documentos oficiais. A MEDLINK só publica perfis depois da validação pela equipa.</Text>
   {fields.map(field=><View key={field.key} style={s.field}>
    <Text style={s.label}>{field.label}{field.required?' *':''}</Text>
    <TextInput value={values[field.key]||''} onChangeText={value=>update(field.key,value)} placeholder={field.placeholder} placeholderTextColor="#91A0B1" style={[s.input,field.multiline&&s.multiline]} multiline={field.multiline} textAlignVertical={field.multiline?'top':'center'} autoCapitalize="sentences"/>
   </View>)}
   <View style={s.notice}><Ionicons name="shield-checkmark-outline" size={18} color={theme.colors.blue}/><Text style={s.noticeText}>Os dados de credenciação são tratados como informação privada e não aparecem no directório público.</Text></View>
   <Text style={s.documentNote}>Depois do registo, será necessário anexar o documento de credenciação. A submissão para análise só fica completa quando o documento for recebido.</Text>
   <Pressable disabled={busy} style={[s.primary,busy&&{opacity:0.65}]} onPress={submit}>{busy?<ActivityIndicator color="white"/>:<><Text style={s.primaryText}>Registar candidatura</Text><Ionicons name="arrow-forward" size={17} color="white"/></>}</Pressable>
  </ScrollView>}
 </KeyboardAvoidingView>;
}
const s=StyleSheet.create({
 page:{flex:1,backgroundColor:theme.colors.background},header:{flexDirection:'row',alignItems:'center',gap:12,paddingHorizontal:18,paddingTop:22,paddingBottom:15,backgroundColor:'white',borderBottomWidth:1,borderBottomColor:theme.colors.border},
 back:{width:38,height:38,borderRadius:12,backgroundColor:theme.colors.blueLight,alignItems:'center',justifyContent:'center'},eyebrow:{fontSize:9,fontWeight:'900',letterSpacing:1.2,color:theme.colors.blue},title:{fontSize:19,fontWeight:'900',color:theme.colors.navy,marginTop:3},
 content:{padding:19,paddingBottom:40},intro:{fontSize:12,lineHeight:19,color:theme.colors.muted,marginBottom:17},field:{marginBottom:13},label:{fontSize:11,fontWeight:'800',color:theme.colors.navy,marginBottom:6},input:{minHeight:45,borderWidth:1,borderColor:theme.colors.border,borderRadius:12,backgroundColor:'white',paddingHorizontal:12,color:theme.colors.text,fontSize:12},multiline:{minHeight:86,paddingTop:11},
 notice:{flexDirection:'row',gap:9,alignItems:'flex-start',backgroundColor:theme.colors.blueLight,borderRadius:12,padding:12,marginTop:4},noticeText:{flex:1,fontSize:10,lineHeight:16,color:theme.colors.navy},documentNote:{fontSize:10,lineHeight:16,color:theme.colors.danger,marginTop:12},
 primary:{minHeight:48,backgroundColor:theme.colors.blue,borderRadius:13,marginTop:17,alignItems:'center',justifyContent:'center',flexDirection:'row',gap:8},primaryText:{color:'white',fontSize:12,fontWeight:'900'},
 success:{flex:1,alignItems:'center',justifyContent:'center',padding:28},successTitle:{fontSize:20,fontWeight:'900',color:theme.colors.navy,marginTop:12},body:{fontSize:12,lineHeight:19,textAlign:'center',color:theme.colors.muted,marginTop:9},reference:{fontSize:10,color:theme.colors.muted,marginTop:14}, 
});