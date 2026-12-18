import { useMemo, useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useLocalSearchParams, router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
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
 const [uploading,setUploading]=useState(false);
 const [applicationId,setApplicationId]=useState('');
 const [document,setDocument]=useState<DocumentPicker.DocumentPickerAsset|null>(null);
 const [documentSent,setDocumentSent]=useState(false);
 async function chooseDocument(){
  const result=await DocumentPicker.getDocumentAsync({type:['application/pdf','image/jpeg','image/png'],copyToCacheDirectory:true,multiple:false});
  if(result.canceled||!result.assets?.[0])return;
  const asset=result.assets[0];
  if(asset.size&&asset.size>10*1024*1024){Alert.alert('Documento demasiado grande','O limite é 10 MB.');return;}
  setDocument(asset);
 }
 async function uploadDocument(){
  if(!supabase||!document||!applicationId)return;
  setUploading(true);
  let uploadedPath='';
  try{
   const {data:sessionData,error:sessionError}=await supabase.auth.getUser();
   if(sessionError||!sessionData.user)throw new Error('A sessão expirou. Entre novamente.');
   const safeName=document.name.replace(/[^a-zA-Z0-9._-]/g,'_').slice(-100)||'credential';
   uploadedPath=`${sessionData.user.id}/${kind}/${applicationId}/${Date.now()}-${safeName}`;
   const fileResponse=await fetch(document.uri);
   if(!fileResponse.ok)throw new Error('Não foi possível ler o documento seleccionado.');
   const bytes=await fileResponse.arrayBuffer();
   const contentType=document.mimeType||'application/octet-stream';
   const {error:storageError}=await supabase.storage.from('medlink-verification-documents').upload(uploadedPath,bytes,{contentType,upsert:false});
   if(storageError)throw storageError;
   const {data,error}=await supabase.functions.invoke('medlink-applications',{body:{action:'attach_verification_document',document_kind:kind,document_id:applicationId,storage_path:uploadedPath}});
   if(error||!data?.success){
    await supabase.storage.from('medlink-verification-documents').remove([uploadedPath]);
    uploadedPath='';
    throw new Error(data?.error||error?.message||'Não foi possível associar o documento à candidatura.');
   }
   setDocumentSent(true);
   Alert.alert('Documento recebido','A candidatura foi enviada para análise da equipa MEDLINK.');
  }catch(error){
   Alert.alert('Falha no envio',error instanceof Error?error.message:'Tente novamente.');
  }finally{setUploading(false);}
 }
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
  {applicationId? <ScrollView contentContainerStyle={s.content}>
   <View style={s.success}>
    <Ionicons name="checkmark-circle" size={48} color={theme.colors.success}/>
    <Text style={s.successTitle}>Candidatura registada</Text>
    <Text style={s.body}>Agora anexe a credencial oficial para a equipa validar os dados. O documento fica privado.</Text>
    <Text selectable style={s.reference}>Referência: {applicationId}</Text>
   </View>
   {documentSent?<View style={s.uploaded}><Ionicons name="shield-checkmark" size={22} color={theme.colors.success}/><Text style={s.uploadedText}>Documento recebido · candidatura pendente de análise</Text></View>:<>
    <Pressable style={s.documentButton} onPress={chooseDocument}><Ionicons name="attach" size={19} color={theme.colors.blue}/><Text style={s.documentButtonText}>{document?document.name:'Seleccionar PDF, JPG ou PNG (máx. 10 MB)'}</Text></Pressable>
    <Pressable disabled={!document||uploading} style={[s.primary,(!document||uploading)&&{opacity:0.55}]} onPress={uploadDocument}>{uploading?<ActivityIndicator color="white"/>:<><Text style={s.primaryText}>Enviar documento e concluir</Text><Ionicons name="cloud-upload-outline" size={17} color="white"/></>}</Pressable>
   </>}
   <Pressable style={s.secondary} onPress={()=>router.replace('/(tabs)/profile')}><Text style={s.secondaryText}>Voltar ao perfil</Text></Pressable>
  </ScrollView>:<ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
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
 success:{alignItems:'center',paddingVertical:12},successTitle:{fontSize:20,fontWeight:'900',color:theme.colors.navy,marginTop:12},body:{fontSize:12,lineHeight:19,textAlign:'center',color:theme.colors.muted,marginTop:9},reference:{fontSize:10,color:theme.colors.muted,marginTop:14},
 documentButton:{minHeight:54,backgroundColor:'white',borderWidth:1,borderStyle:'dashed',borderColor:theme.colors.blue,borderRadius:12,padding:12,flexDirection:'row',alignItems:'center',gap:9},documentButtonText:{flex:1,fontSize:11,fontWeight:'700',color:theme.colors.blue},uploaded:{flexDirection:'row',alignItems:'center',gap:10,backgroundColor:'#EAF7F1',borderRadius:12,padding:13},uploadedText:{flex:1,fontSize:11,fontWeight:'800',color:theme.colors.success},secondary:{alignItems:'center',padding:13,marginTop:7},secondaryText:{fontSize:11,fontWeight:'800',color:theme.colors.blue}, 
});