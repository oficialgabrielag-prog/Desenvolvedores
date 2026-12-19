import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Linking, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '@/lib/supabase';
import { theme } from '@/constants/theme';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

type Plan={id:string;code:string;name:string;audience:string;description:string;price_aoa:number;duration_days:number;features:string[]};
type Payment={id:string;plan_name:string;amount_aoa:number;payment_method:string;transaction_reference:string;status:string;admin_note?:string|null;created_at:string};
type Subscription={id:string;status:string;starts_at:string;ends_at:string;plan?:{name?:string;features?:string[]}|null};
const money=(n:number)=>new Intl.NumberFormat('pt-AO').format(n)+' Kz';

export default function PlansScreen(){
 const insets=useSafeAreaInsets();
 const [plans,setPlans]=useState<Plan[]>([]);
 const [payments,setPayments]=useState<Payment[]>([]);
 const [subscriptions,setSubscriptions]=useState<Subscription[]>([]);
 const [paymentNumber,setPaymentNumber]=useState('+244 976 848 444');
 const [selected,setSelected]=useState<Plan|null>(null);
 const [method,setMethod]=useState<'multicaixa_express'|'unitel_money'>('multicaixa_express');
 const [payerPhone,setPayerPhone]=useState('');
 const [reference,setReference]=useState('');
 const [busy,setBusy]=useState(false);
 const [loading,setLoading]=useState(true);
 const [createdId,setCreatedId]=useState('');
 const [waOpened,setWaOpened]=useState(false);
 const [error,setError]=useState('');

 const load=useCallback(async()=>{
  if(!supabase){setLoading(false);setError('Servidor indisponível.');return;}
  try {
   const {data,error:err}=await supabase.functions.invoke('medlink-admin',{body:{action:'payment_catalog'}});
   if(err||data?.error){setError(data?.error??err?.message??'Não foi possível carregar os planos.');setLoading(false);return;}
   setPlans(data?.plans??[]);setPayments(data?.payments??[]);setSubscriptions(data?.subscriptions??[]);
   setPaymentNumber(data?.payment_number??'+244 976 848 444');setError('');setLoading(false);
  } catch(cause) {
   console.error('[MEDLINK plans] catalog load failed',cause);
   setError(cause instanceof Error?cause.message:'Falha inesperada ao carregar planos.');setLoading(false);
  }
 },[]);
 useEffect(()=>{void load();},[load]);

 async function createRequest(){
  if(!selected){Alert.alert('Escolha um plano','Seleccione o plano que pretende activar.');return;}
  if(payerPhone.trim().length<7||reference.trim().length<3){Alert.alert('Dados incompletos','Indique o telefone de origem e a referência da transacção.');return;}
  if(!supabase)return;
  setBusy(true);
  const {data,error:err}=await supabase.functions.invoke('medlink-admin',{body:{
   action:'create_payment_request',plan_id:selected.id,payment_method:method,payer_phone:payerPhone.trim(),transaction_reference:reference.trim()
  }});
  setBusy(false);
  if(err||data?.error){Alert.alert('Pedido não registado',data?.error??'Não foi possível registar o pedido.');return;}
  const req=data.request as Payment;
  setCreatedId(req.id);
  const methodName=method==='multicaixa_express'?'Multicaixa Express':'Unitel Money';
  const message=[
   'MEDLINK ANGOLA · COMPROVATIVO DE PAGAMENTO',
   'Pedido: '+req.id,
   'Plano: '+req.plan_name,
   'Valor: '+money(req.amount_aoa),
   'Método: '+methodName,
   'Telefone pagador: '+payerPhone.trim(),
   'Referência: '+reference.trim(),
   'Por favor, anexo o comprovativo desta transacção para validação do administrador.'
  ].join('\n');
  const url='https://wa.me/244976848444?text='+encodeURIComponent(message);
  try{await Linking.openURL(url);setWaOpened(true);}
  catch{Alert.alert('WhatsApp indisponível','O pedido ficou registado como pendente. Abra o WhatsApp e envie o comprovativo para +244 976 848 444.');}
  await load();
 }

 async function confirmSent(){
  if(!supabase||!createdId)return;
  setBusy(true);
  const {data,error:err}=await supabase.functions.invoke('medlink-admin',{body:{action:'mark_whatsapp_sent',payment_request_id:createdId}});
  setBusy(false);
  if(err||data?.error){Alert.alert('Não foi possível actualizar',data?.error??'Tente novamente.');return;}
  Alert.alert('Pedido enviado','O pedido está pendente. O administrador irá confirmar o recebimento antes de activar o plano.');
  setCreatedId('');setWaOpened(false);setReference('');setSelected(null);await load();
 }

 const activeSubscription=subscriptions.find(s=>s.status==='active'&&new Date(s.ends_at).getTime()>Date.now());
 if(loading)return <View style={s.center}><ActivityIndicator size="large" color={theme.colors.blue}/><Text style={s.muted}>A carregar planos…</Text></View>;
 return <View style={[s.page,{paddingTop:insets.top+8}]}>
  <View style={s.header}>
   <Pressable onPress={()=>router.back()}><Ionicons name="arrow-back" size={23} color={theme.colors.navy}/></Pressable>
   <View style={{flex:1}}><Text style={s.title}>Planos MEDLINK</Text><Text style={s.sub}>Planos profissionais e institucionais</Text></View>
   <Pressable onPress={()=>void load()}><Ionicons name="refresh" size={21} color={theme.colors.blue}/></Pressable>
  </View>
  <ScrollView contentContainerStyle={s.content}>
   {!!error&&<View style={s.errorBox}><Text style={s.errorText}>{error}</Text><Pressable onPress={()=>void load()}><Text style={s.retry}>Tentar novamente</Text></Pressable></View>}
   <View style={s.notice}><Ionicons name="shield-checkmark" size={20} color={theme.colors.blue}/><Text style={s.noticeText}>Pagamentos manuais e activação segura. O plano só é activado depois de o administrador confirmar o recebimento.</Text></View>
   {activeSubscription&&<View style={s.active}><Text style={s.activeTitle}>PLANO ACTIVO</Text><Text style={s.activeName}>{activeSubscription.plan?.name??'Subscrição MEDLINK'}</Text><Text style={s.muted}>Válido até {new Date(activeSubscription.ends_at).toLocaleDateString('pt-AO')}</Text><Text style={s.activeTools}>FERRAMENTAS INCLUÍDAS</Text>{(activeSubscription.plan?.features??[]).map((feature,i)=><View key={i} style={s.feature}><Ionicons name="checkmark-circle" size={14} color={theme.colors.success}/><Text style={s.featureText}>{feature}</Text></View>)}</View>}
   <Text style={s.section}>ESCOLHA O SEU PLANO</Text>
   {plans.map(p=><Pressable key={p.id} onPress={()=>setSelected(p)} style={[s.plan,selected?.id===p.id&&s.planSelected]}>
    <View style={s.planHead}><View style={{flex:1}}><Text style={s.planName}>{p.name}</Text><Text style={s.planDesc}>{p.description}</Text></View><View style={s.price}><Text style={s.priceValue}>{money(p.price_aoa)}</Text><Text style={s.pricePeriod}>/{p.duration_days} dias</Text></View></View>
    {(p.features??[]).map((f,i)=><View key={i} style={s.feature}><Ionicons name="checkmark-circle" size={15} color={theme.colors.success}/><Text style={s.featureText}>{f}</Text></View>)}
    <Text style={[s.selectLabel,selected?.id===p.id&&{color:theme.colors.blue}]}>{selected?.id===p.id?'PLANO SELECCIONADO':'Seleccionar plano'}</Text>
   </Pressable>)}
   <Text style={s.section}>PAGAMENTO</Text>
   <View style={s.card}>
    <Text style={s.label}>Método de pagamento</Text>
    <View style={s.methods}>
     <Pressable onPress={()=>setMethod('multicaixa_express')} style={[s.method,method==='multicaixa_express'&&s.methodActive]}><Ionicons name="card-outline" size={19} color={theme.colors.blue}/><Text style={s.methodText}>Multicaixa Express</Text></Pressable>
     <Pressable onPress={()=>setMethod('unitel_money')} style={[s.method,method==='unitel_money'&&s.methodActive]}><Ionicons name="phone-portrait-outline" size={19} color={theme.colors.blue}/><Text style={s.methodText}>Unitel Money</Text></Pressable>
    </View>
    <Text style={s.label}>Número de destino</Text><Text style={s.number}>{paymentNumber}</Text>
    <Text style={s.help}>Envie o valor exacto do plano para este número. Depois informe os dados da transacção e envie o comprovativo pelo WhatsApp.</Text>
    <Text style={s.label}>Telefone de onde efectuou o pagamento</Text>
    <TextInput value={payerPhone} onChangeText={setPayerPhone} placeholder="+244 9XX XXX XXX" keyboardType="phone-pad" style={s.input}/>
    <Text style={s.label}>Referência / ID da transacção</Text>
    <TextInput value={reference} onChangeText={setReference} placeholder="Referência apresentada após pagamento" autoCapitalize="characters" style={s.input}/>
    <Pressable disabled={busy||!selected} onPress={()=>void createRequest()} style={[s.submit,(busy||!selected)&&s.disabled]}>{busy?<ActivityIndicator color="white"/>:<><Ionicons name="logo-whatsapp" size={19} color="white"/><Text style={s.submitText}>Registar pedido e enviar comprovativo</Text></>}</Pressable>
    {createdId!==''&&<><Pressable disabled={busy} onPress={()=>void Linking.openURL('https://wa.me/244976848444?text='+encodeURIComponent('MEDLINK · Pedido '+createdId+'. Vou anexar o comprovativo nesta conversa.'))} style={s.confirm}><Text style={s.confirmText}>{waOpened?'Abrir WhatsApp novamente':'Abrir WhatsApp para enviar comprovativo'}</Text></Pressable><Pressable disabled={busy} onPress={()=>void confirmSent()} style={[s.confirm,{backgroundColor:'#EAF3FB'}]}><Text style={[s.confirmText,{color:theme.colors.blue}]}>Já enviei o comprovativo</Text></Pressable></>}
    <Text style={s.help}>O envio pelo WhatsApp exige que anexe manualmente a imagem ou PDF do comprovativo na conversa. O pedido ficará pendente até à confirmação do administrador.</Text>
   </View>
   <Text style={s.section}>HISTÓRICO DE PEDIDOS</Text>
   {payments.length===0?<Text style={s.empty}>Ainda não existem pedidos de pagamento.</Text>:payments.map(p=><View key={p.id} style={s.history}>
    <View style={{flex:1}}><Text style={s.historyName}>{p.plan_name}</Text><Text style={s.help}>{money(p.amount_aoa)} · {p.payment_method==='unitel_money'?'Unitel Money':'Multicaixa Express'}</Text><Text style={s.help}>Ref. {p.transaction_reference} · {new Date(p.created_at).toLocaleDateString('pt-AO')}</Text>{!!p.admin_note&&<Text style={s.help}>Nota: {p.admin_note}</Text>}</View>
    <Text style={[s.status,p.status==='approved'?s.statusOk:p.status==='rejected'?s.statusNo:s.statusPending]}>{p.status==='approved'?'Aprovado':p.status==='rejected'?'Rejeitado':p.status==='cancelled'?'Cancelado':'Pendente'}</Text>
   </View>)}
   <Text style={s.footer}>Dúvidas sobre pagamentos: WhatsApp +244 976 848 444. Não envie senhas, PINs ou códigos secretos.</Text>
  </ScrollView>
 </View>
}
export function ErrorBoundary({ error, retry }: { error: Error; retry: () => void }) {
  console.error('[MEDLINK plans render error]', error);
  return <View style={{flex:1,backgroundColor:theme.colors.background,justifyContent:'center',padding:24,gap:12}}>
    <Text style={{fontSize:20,fontWeight:'900',color:theme.colors.navy}}>Não foi possível abrir Planos e pagamentos</Text>
    <Text style={{fontSize:12,color:theme.colors.muted}}>{error.message}</Text>
    <Pressable onPress={retry} style={{backgroundColor:theme.colors.blue,padding:14,borderRadius:12,alignItems:'center'}}><Text style={{color:'white',fontWeight:'900'}}>Tentar novamente</Text></Pressable>
  </View>;
}

const s=StyleSheet.create({errorBox:{backgroundColor:'#FFF3F2',borderWidth:1,borderColor:'#F4D8D5',borderRadius:12,padding:12,gap:8},errorText:{fontSize:12,color:theme.colors.danger},retry:{fontSize:11,fontWeight:'900',color:theme.colors.blue},
 page:{flex:1,backgroundColor:theme.colors.background,paddingTop:20},header:{flexDirection:'row',alignItems:'center',gap:13,paddingHorizontal:19,paddingBottom:15,borderBottomWidth:1,borderColor:theme.colors.border},
 title:{fontSize:21,fontWeight:'900',color:theme.colors.navy},sub:{fontSize:10,color:theme.colors.muted,marginTop:3},content:{padding:17,paddingBottom:40},
 notice:{flexDirection:'row',gap:10,backgroundColor:'#EAF3FC',padding:13,borderRadius:13,alignItems:'center'},noticeText:{flex:1,fontSize:11,lineHeight:16,color:theme.colors.text},
 active:{backgroundColor:'#EAF7F1',padding:15,borderRadius:14,marginTop:13},activeTitle:{fontSize:9,fontWeight:'900',color:'#26785B'},activeTools:{fontSize:9,fontWeight:'900',color:'#26785B',marginTop:12,marginBottom:2},activeName:{fontSize:16,fontWeight:'900',color:theme.colors.navy,marginTop:5},
 section:{fontSize:10,fontWeight:'900',letterSpacing:1.1,color:'#8A9AAC',marginTop:22,marginBottom:10},
 plan:{backgroundColor:'white',borderWidth:1,borderColor:theme.colors.border,borderRadius:16,padding:15,marginBottom:10},planSelected:{borderColor:theme.colors.blue,borderWidth:2},
 planHead:{flexDirection:'row',gap:8,alignItems:'flex-start'},planName:{fontSize:15,fontWeight:'900',color:theme.colors.navy},planDesc:{fontSize:10,color:theme.colors.muted,marginTop:4},price:{alignItems:'flex-end'},priceValue:{fontSize:15,fontWeight:'900',color:theme.colors.blue},pricePeriod:{fontSize:9,color:theme.colors.muted},
 feature:{flexDirection:'row',alignItems:'center',gap:7,marginTop:8},featureText:{fontSize:10,color:theme.colors.text,flex:1},selectLabel:{fontSize:9,fontWeight:'900',color:theme.colors.muted,marginTop:13},
 card:{backgroundColor:'white',borderWidth:1,borderColor:theme.colors.border,borderRadius:16,padding:15},label:{fontSize:11,fontWeight:'800',color:theme.colors.text,marginTop:12,marginBottom:7},
 methods:{flexDirection:'row',gap:8},method:{flex:1,borderWidth:1,borderColor:theme.colors.border,borderRadius:11,padding:10,alignItems:'center',gap:6},methodActive:{borderColor:theme.colors.blue,backgroundColor:'#EFF6FD'},methodText:{fontSize:10,fontWeight:'800',color:theme.colors.text,textAlign:'center'},
 number:{fontSize:18,fontWeight:'900',color:theme.colors.blue},help:{fontSize:10,color:theme.colors.muted,lineHeight:15,marginTop:7},input:{borderWidth:1,borderColor:theme.colors.border,borderRadius:10,padding:12,color:theme.colors.text,fontSize:12,backgroundColor:'#FAFCFE'},
 submit:{backgroundColor:'#1769AA',borderRadius:12,padding:14,alignItems:'center',justifyContent:'center',flexDirection:'row',gap:8,marginTop:17},submitText:{color:'white',fontSize:11,fontWeight:'900'},disabled:{opacity:.5},
 confirm:{backgroundColor:'#E9F7F0',padding:13,borderRadius:11,alignItems:'center',marginTop:10},confirmText:{fontSize:11,fontWeight:'900',color:'#247553'},
 history:{backgroundColor:'white',borderRadius:13,padding:13,marginBottom:8,flexDirection:'row',alignItems:'center',gap:10,borderWidth:1,borderColor:theme.colors.border},historyName:{fontSize:12,fontWeight:'900',color:theme.colors.navy},
 status:{fontSize:9,fontWeight:'900',paddingHorizontal:9,paddingVertical:6,borderRadius:8,overflow:'hidden'},statusOk:{backgroundColor:'#E5F5EC',color:'#267A52'},statusNo:{backgroundColor:'#FCEBEC',color:'#A33B42'},statusPending:{backgroundColor:'#FFF4DB',color:'#926B1D'},
 empty:{fontSize:11,color:theme.colors.muted,padding:14,backgroundColor:'white',borderRadius:12},footer:{fontSize:10,color:theme.colors.muted,textAlign:'center',marginTop:20},center:{flex:1,alignItems:'center',justifyContent:'center',gap:9},muted:{fontSize:11,color:theme.colors.muted}
});
