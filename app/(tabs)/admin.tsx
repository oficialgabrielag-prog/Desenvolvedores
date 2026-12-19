// Manual payment review requires the administrator to verify the transaction before activating a plan.
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Linking, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '@/lib/supabase';
import { theme } from '@/constants/theme';
import { ClickableName } from '@/components/ClickableName';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

type Professional = {
  professional_id: string; full_name: string; professional_type: string; specialty: string;
  province: string; municipality: string; credential_type: string;
  registration_number: string | null; document_storage_path: string | null; submitted_at: string;
};
type Facility = { id: string; name: string; facility_type: string; province: string; municipality: string; address: string | null; phone: string | null; document_storage_path: string | null; credential_type: string | null; registration_number: string | null };
type Appointment = { id: string; professional_id: string | null; facility_id: string | null; requested_at: string };
type Plan = { id:string; name:string; code:string; audience:string; description:string; price_aoa:number; duration_days:number; is_active:boolean; features:string[] };
type Payment = { id:string; user_id:string; plan_name:string; amount_aoa:number; payment_method:string; payer_phone:string; transaction_reference:string; created_at:string; whatsapp_sent_at:string|null; profile?:{full_name:string;phone:string|null}|null };
type ActiveSubscription = {id:string;user_id:string;payment_request_id:string;starts_at:string;ends_at:string;plan?:{name:string;code:string}|null;profile?:{full_name:string;phone:string|null}|null};
type FeedReport = {id:string;post_id:string;reporter_id:string;reason:string;created_at:string;post?:{content:string;author_id:string}|null;reporter_profile?:{full_name:string}|null;author_profile?:{full_name:string}|null};
type Dashboard = { pending_professionals: Professional[]; pending_facilities: Facility[]; pending_appointments: Appointment[]; pending_payments:Payment[]; pending_feed_reports:FeedReport[]; active_subscriptions_list:ActiveSubscription[]; plans:Plan[]; billing:{commission_percent:number;active_subscriptions:number;approved_payments:number} };

const empty: Dashboard = { pending_professionals: [], pending_facilities: [], pending_appointments: [], pending_payments:[], pending_feed_reports:[], active_subscriptions_list:[], plans:[], billing:{commission_percent:10,active_subscriptions:0,approved_payments:0} };

export default function AdminScreen() {
  const insets = useSafeAreaInsets();
  const [data, setData] = useState<Dashboard>(empty);
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [planEdits,setPlanEdits]=useState<Record<string,{price:string;days:string;active:boolean;features:string}>>({});
  const [commission,setCommission]=useState('10');

  const load = useCallback(async () => {
    if (!supabase) { setError('Ligação ao servidor indisponível.'); setLoading(false); return; }
    setLoading(true); setError('');
    try {
    const { data: response, error: requestError } = await supabase.functions.invoke('medlink-admin', { body: { action: 'dashboard' } });
    if (requestError || response?.error) {
      const context = (requestError as any)?.context;
      const status = context?.status;
      let detail = response?.error || requestError?.message || 'Erro desconhecido.';
      console.error('[MEDLINK admin dashboard]', { status, detail, requestError, response });
      const friendly = status === 401 ? 'A sessão expirou. Entre novamente.'
        : status === 403 ? 'A sua conta não tem autorização de administrador.'
        : status >= 500 ? 'O servidor de administração devolveu um erro: ' + detail
        : !status && requestError ? 'Sem ligação ao servidor. Verifique a Internet.'
        : detail;
      setError(friendly);
      setLoading(false); return;
    }
    setData({
      pending_professionals: Array.isArray(response?.pending_professionals) ? response.pending_professionals : [],
      pending_facilities: Array.isArray(response?.pending_facilities) ? response.pending_facilities : [],
      pending_appointments: Array.isArray(response?.pending_appointments) ? response.pending_appointments : [],
      pending_payments: Array.isArray(response?.pending_payments) ? response.pending_payments : [],
      pending_feed_reports: Array.isArray(response?.pending_feed_reports) ? response.pending_feed_reports : [],
      active_subscriptions_list: Array.isArray(response?.active_subscriptions_list) ? response.active_subscriptions_list : [],
      plans: Array.isArray(response?.plans) ? response.plans : [],
      billing: response?.billing ?? {commission_percent:10,active_subscriptions:0,approved_payments:0},
    });
    setPlanEdits(Object.fromEntries((response?.plans ?? []).map((p:Plan)=>[p.id,{price:String(p.price_aoa),days:String(p.duration_days),active:p.is_active,features:(p.features??[]).join(String.fromCharCode(10))}])));
    setCommission(String(response?.billing?.commission_percent ?? 10));
    setLoading(false);
    } catch (cause) {
      console.error('[MEDLINK admin dashboard] unexpected client error', cause);
      setError('Falha ao abrir o painel: '+(cause instanceof Error ? cause.message : 'erro inesperado'));
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function act(key: string, payload: Record<string, string>, success: string) {
    if (!supabase) return;
    setWorking(key);
    const { data: result, error: actionError } = await supabase.functions.invoke('medlink-admin', { body: payload });
    setWorking(null);
    if (actionError || result?.error) {
      Alert.alert('Acção não concluída', result?.error ?? 'Tente novamente.');
      return;
    }
    Alert.alert('Actualizado', success);
    await load();
  }

  async function openDocument(kind: 'professional' | 'facility', id: string) {
    if (!supabase) return;
    setWorking(id);
    const { data: result, error: requestError } = await supabase.functions.invoke('medlink-admin', {
      body: { action: 'verification_document_url', document_kind: kind, document_id: id },
    });
    setWorking(null);
    if (requestError || !result?.signedUrl) {
      Alert.alert('Documento indisponível', result?.error ?? 'Não foi possível abrir o documento.');
      return;
    }
    await Linking.openURL(result.signedUrl).catch(() => Alert.alert('Não foi possível abrir', 'O dispositivo não conseguiu abrir o documento.'));
  }

  async function reviewPayment(id:string,decision:'approved'|'rejected') {
    const message=decision==='approved'?'Confirmou no Multicaixa Express/Unitel Money que o dinheiro entrou na conta? Só aprove depois de verificar a transacção real.':'Confirmar rejeição deste pedido?';
    Alert.alert(decision==='approved'?'Confirmar recebimento':'Rejeitar pagamento',message,[{text:'Cancelar',style:'cancel'},{text:decision==='approved'?'Sim, activar plano':'Rejeitar',style:decision==='approved'?'default':'destructive',onPress:()=>void act(id,{action:'review_payment',payment_request_id:id,decision},decision==='approved'?'Pagamento confirmado e plano activado.':'Pedido de pagamento rejeitado.')}]);
  }
  async function savePlan(plan:Plan) {
    const edit=planEdits[plan.id]; if(!edit)return;
    await act(plan.id,{action:'update_plan',plan_id:plan.id,price_aoa:edit.price,duration_days:edit.days,is_active:String(edit.active),description:plan.description,features:edit.features},'Plano actualizado.');
  }
  async function saveCommission() {
    await act('commission',{action:'update_commission',commission_percent:commission},'Comissão actualizada.');
  }

  async function prepareDocumentStorage() {
    await act('document-storage', { action: 'initialize_document_storage' }, 'Armazenamento privado de documentos preparado.');
  }

  if (loading) return <View style={s.center}><ActivityIndicator size="large" color={theme.colors.blue}/><Text style={s.muted}>A carregar administração…</Text></View>;

  return (
    <View style={[s.page,{paddingTop:insets.top+8}]}>
      <View style={s.header}>
        <Pressable onPress={() => router.back()} hitSlop={10}><Ionicons name="arrow-back" size={22} color={theme.colors.navy}/></Pressable>
        <View style={{flex:1}}><Text style={s.title}>Administração</Text><Text style={s.subtitle}>MEDLINK Angola · Área restrita</Text></View>
        <Pressable onPress={() => void load()}><Ionicons name="refresh" size={21} color={theme.colors.blue}/></Pressable>
      </View>
      {error ? <View style={s.error}><Text style={s.errorText}>{error}</Text><Pressable onPress={() => void load()}><Text style={s.retry}>Tentar novamente</Text></Pressable></View> : (
        <ScrollView contentContainerStyle={s.content}>
          <Pressable disabled={!!working} onPress={() => void prepareDocumentStorage()} style={[s.button,s.approve,{marginBottom:12}]}><Text style={s.buttonText}>Preparar armazenamento privado de documentos</Text></Pressable>
          <View style={s.stats}>
            <View style={s.stat}><Text style={s.statNumber}>{data.pending_professionals.length}</Text><Text style={s.statLabel}>Profissionais</Text></View>
            <View style={s.stat}><Text style={s.statNumber}>{data.pending_facilities.length}</Text><Text style={s.statLabel}>Unidades</Text></View>
            <View style={s.stat}><Text style={s.statNumber}>{data.pending_appointments.length}</Text><Text style={s.statLabel}>Consultas</Text></View>
          </View>

          <Text style={s.section}>PAGAMENTOS PENDENTES · EXPRESS / UNITEL MONEY</Text>
          {data.pending_payments.length===0 ? <Text style={s.empty}>Não existem pagamentos pendentes.</Text> : data.pending_payments.map(p=>(
            <View key={p.id} style={s.card}>
              <Text style={s.cardTitle}>{p.plan_name} · {new Intl.NumberFormat('pt-AO').format(p.amount_aoa)} Kz</Text>
              <View style={s.metaRow}><Text style={s.meta}>Cliente: </Text><ClickableName name={p.profile?.full_name ?? 'Utilizador MEDLINK'} userId={p.user_id} style={s.metaLink}/></View>
              <Text style={s.meta}>Método: {p.payment_method==='unitel_money'?'Unitel Money':'Multicaixa Express'} · Pagador: {p.payer_phone}</Text>
              <Text style={s.meta}>Referência: {p.transaction_reference}</Text>
              <Text style={s.meta}>Pedido: {new Date(p.created_at).toLocaleString('pt-AO')}</Text>
              <Text style={s.document}>{p.whatsapp_sent_at ? 'O utilizador confirmou o envio do comprovativo pelo WhatsApp. Confirme a transacção real antes de activar.' : 'Pedido registado; o utilizador ainda não confirmou o envio do comprovativo. Aguarde a prova e confirme a entrada do dinheiro antes de activar.'}</Text>
              <View style={s.actions}>
                <Pressable disabled={!!working} onPress={()=>void reviewPayment(p.id,'approved')} style={[s.button,s.approve]}><Text style={[s.buttonText,{color:'white'}]}>Confirmar e activar</Text></Pressable>
                <Pressable disabled={!!working} onPress={()=>void reviewPayment(p.id,'rejected')} style={[s.button,s.reject]}><Text style={s.buttonText}>Rejeitar</Text></Pressable>
              </View>
            </View>
          ))}

          <Text style={s.section}>SUBSCRIÇÕES ACTIVAS</Text>
          {data.active_subscriptions_list.length===0 ? <Text style={s.empty}>Ainda não existem planos activos.</Text> : data.active_subscriptions_list.map(sub=>(
            <View key={sub.id} style={s.card}>
              <Text style={s.cardTitle}>{sub.plan?.name??'Plano MEDLINK'}</Text>
              <View style={s.metaRow}><Text style={s.meta}>Titular: </Text><ClickableName name={sub.profile?.full_name??'Utilizador MEDLINK'} userId={sub.user_id} style={s.metaLink}/></View>
              <Text style={s.meta}>Início: {new Date(sub.starts_at).toLocaleDateString('pt-AO')} · Termina: {new Date(sub.ends_at).toLocaleDateString('pt-AO')}</Text>
              <Pressable disabled={!!working} onPress={()=>Alert.alert('Suspender plano','O utilizador perderá o acesso às ferramentas pagas deste plano. Confirmar?', [{text:'Cancelar',style:'cancel'},{text:'Suspender',style:'destructive',onPress:()=>void act(sub.id,{action:'suspend_subscription',subscription_id:sub.id},'Subscrição suspensa.')}])} style={[s.button,s.reject,{marginTop:10}]}><Text style={s.buttonText}>Suspender subscrição</Text></Pressable>
            </View>
          ))}

          <Text style={s.section}>PLANOS E FERRAMENTAS</Text>
          <View style={s.card}>
            <Text style={s.cardTitle}>Comissão por consulta paga</Text>
            <Text style={s.meta}>Percentagem configurável pelo administrador (0% a 30%).</Text>
            <View style={s.actions}>
              <TextInput value={commission} onChangeText={setCommission} keyboardType="numeric" style={[s.input,{flex:1}]} placeholder="10"/>
              <Pressable onPress={()=>void saveCommission()} disabled={!!working} style={[s.button,s.approve]}><Text style={[s.buttonText,{color:'white'}]}>Guardar %</Text></Pressable>
            </View>
            <Text style={s.document}>Subscrições activas: {data.billing.active_subscriptions} · Pagamentos aprovados: {data.billing.approved_payments}</Text>
          </View>
          {data.plans.map(plan=>{
            const edit=planEdits[plan.id]??{price:String(plan.price_aoa),days:String(plan.duration_days),active:plan.is_active,features:(plan.features??[]).join(String.fromCharCode(10))};
            return <View key={plan.id} style={s.card}>
              <Text style={s.cardTitle}>{plan.name}</Text>
              <Text style={s.meta}>{plan.audience==='professional'?'Profissional':plan.audience==='clinic'?'Clínica':'Hospital'} · {plan.features?.length??0} ferramentas incluídas</Text>
              <Text style={s.inputLabel}>Preço (Kz)</Text>
              <TextInput value={edit.price} onChangeText={v=>setPlanEdits(old=>({...old,[plan.id]:{...edit,price:v}}))} keyboardType="numeric" style={s.input}/>
              <Text style={s.inputLabel}>Duração (dias)</Text>
              <TextInput value={edit.days} onChangeText={v=>setPlanEdits(old=>({...old,[plan.id]:{...edit,days:v}}))} keyboardType="numeric" style={s.input}/>
              <Pressable onPress={()=>setPlanEdits(old=>({...old,[plan.id]:{...edit,active:!edit.active}}))} style={s.toggle}>
                <Ionicons name={edit.active?'checkbox':'square-outline'} size={18} color={theme.colors.blue}/>
                <Text style={s.meta}>{edit.active?'Plano disponível para compra':'Plano desactivado'}</Text>
              </Pressable>
              <Text style={s.inputLabel}>Ferramentas incluídas (uma por linha)</Text>
              <TextInput value={edit.features} onChangeText={v=>setPlanEdits(old=>({...old,[plan.id]:{...edit,features:v}}))} multiline numberOfLines={5} textAlignVertical="top" style={[s.input,{minHeight:100}]}/>
              
              <Pressable onPress={()=>void savePlan(plan)} disabled={!!working} style={[s.button,s.approve,{marginTop:12}]}><Text style={[s.buttonText,{color:'white'}]}>Guardar plano</Text></Pressable>
            </View>;
          })}

          <Text style={s.section}>MODERAÇÃO DO FEED · DENÚNCIAS</Text>
          {data.pending_feed_reports.length===0 ? <Text style={s.empty}>Não existem denúncias pendentes.</Text> : data.pending_feed_reports.map(report=>(
            <View key={report.id} style={s.card}>
              <Text style={s.cardTitle}>Publicação denunciada</Text>
              <View style={s.metaRow}><Text style={s.meta}>Autor: </Text>{!!report.post?.author_id?<ClickableName name={report.author_profile?.full_name??'Membro MEDLINK'} userId={report.post.author_id} style={s.metaLink}/>:<Text style={s.meta}>Membro MEDLINK</Text>}</View>
              <View style={s.metaRow}><Text style={s.meta}>Denunciante: </Text><ClickableName name={report.reporter_profile?.full_name??'Membro MEDLINK'} userId={report.reporter_id} style={s.metaLink}/></View>
              <Text style={s.document}>Motivo: {report.reason}</Text>
              <Text style={s.meta}>{report.post?.content??'Conteúdo não disponível'}</Text>
              <Text style={s.document}>Recebida: {new Date(report.created_at).toLocaleString('pt-AO')}</Text>
              <View style={s.actions}>
                <Pressable disabled={!!working} onPress={()=>void act(report.id,{action:'review_feed_report',report_id:report.id,decision:'hidden'},'Publicação ocultada e denúncia analisada.')} style={[s.button,s.reject]}><Text style={s.buttonText}>Ocultar publicação</Text></Pressable>
                <Pressable disabled={!!working} onPress={()=>void act(report.id,{action:'review_feed_report',report_id:report.id,decision:'dismissed'},'Denúncia arquivada.')} style={[s.button,{backgroundColor:'#EAF1F8'}]}><Text style={s.buttonText}>Arquivar denúncia</Text></Pressable>
              </View>
            </View>
          ))}

          <Text style={s.section}>VERIFICAÇÃO DE PROFISSIONAIS</Text>
          {data.pending_professionals.length === 0 ? <Text style={s.empty}>Não existem pedidos pendentes.</Text> : data.pending_professionals.map(item => (
            <View key={item.professional_id} style={s.card}>
              <Text style={s.cardTitle}>{item.full_name}</Text>
              <Text style={s.meta}>{item.professional_type} · {item.specialty}</Text>
              <Text style={s.meta}>{item.municipality}, {item.province}</Text>
              <Text style={s.meta}>Credencial: {item.credential_type}{item.registration_number ? ' · '+item.registration_number : ''}</Text>
              <Text style={s.document}>{item.document_storage_path ? 'Documento indicado: '+item.document_storage_path : 'Documento digital não anexado · aprovação bloqueada'}</Text>
              <View style={s.actions}>
                <Pressable disabled={!!working || !item.document_storage_path} onPress={() => void openDocument('professional',item.professional_id)} style={[s.button,{backgroundColor:'#EAF1F8'}]}><Text style={s.buttonText}>Ver documento</Text></Pressable>
                <Pressable disabled={!!working || !item.document_storage_path} onPress={() => void act(item.professional_id,{action:'review_professional',professional_id:item.professional_id,decision:'approved'},'Profissional aprovado e publicado no directório.')} style={[s.button,s.approve]}><Text style={s.buttonText}>Aprovar</Text></Pressable>
                <Pressable disabled={!!working} onPress={() => Alert.alert('Rejeitar pedido','Confirmar rejeição desta candidatura?', [{text:'Cancelar',style:'cancel'},{text:'Rejeitar',style:'destructive',onPress:()=>void act(item.professional_id,{action:'review_professional',professional_id:item.professional_id,decision:'rejected'},'Candidatura rejeitada.')}])} style={[s.button,s.reject]}><Text style={s.buttonText}>Rejeitar</Text></Pressable>
              </View>
            </View>
          ))}

          <Text style={s.section}>UNIDADES DE SAÚDE</Text>
          {data.pending_facilities.length === 0 ? <Text style={s.empty}>Não existem unidades pendentes.</Text> : data.pending_facilities.map(item => (
            <View key={item.id} style={s.card}>
              <Text style={s.cardTitle}>{item.name}</Text>
              <Text style={s.meta}>{item.facility_type} · {item.municipality}, {item.province}</Text>
              {!!item.address && <Text style={s.meta}>{item.address}</Text>}
              <Text style={s.document}>{item.document_storage_path ? `Documento legal anexado · ${item.credential_type ?? 'credencial'}` : 'Documento legal não anexado · activação bloqueada'}</Text>
              <View style={s.actions}>
                <Pressable disabled={!!working || !item.document_storage_path} onPress={() => void openDocument('facility',item.id)} style={[s.button,{backgroundColor:'#EAF1F8'}]}><Text style={s.buttonText}>Ver documento</Text></Pressable>
                <Pressable disabled={!!working || !item.document_storage_path} onPress={() => void act(item.id,{action:'review_facility',facility_id:item.id,decision:'active'},'Unidade activada no directório.')} style={[s.button,s.approve]}><Text style={s.buttonText}>Verificar e activar</Text></Pressable>
                <Pressable disabled={!!working} onPress={() => void act(item.id,{action:'review_facility',facility_id:item.id,decision:'suspended'},'Unidade suspensa.')} style={[s.button,s.reject]}><Text style={s.buttonText}>Suspender</Text></Pressable>
              </View>
            </View>
          ))}

          <Text style={s.section}>PEDIDOS DE CONSULTA</Text>
          {data.pending_appointments.length === 0 ? <Text style={s.empty}>Não existem pedidos pendentes.</Text> : data.pending_appointments.map(item => (
            <View key={item.id} style={s.card}>
              <Text style={s.cardTitle}>Pedido · {new Date(item.requested_at).toLocaleString('pt-AO')}</Text>
              <View style={s.actions}>
                <Pressable disabled={!!working} onPress={() => void act(item.id,{action:'set_appointment_status',appointment_id:item.id,decision:'confirmed'},'Consulta confirmada. Foi tentado o envio de notificação ao paciente.')} style={[s.button,s.approve]}><Text style={s.buttonText}>Confirmar</Text></Pressable>
                <Pressable disabled={!!working} onPress={() => void act(item.id,{action:'set_appointment_status',appointment_id:item.id,decision:'rejected'},'Pedido recusado. Foi tentado o envio de notificação ao paciente.')} style={[s.button,s.reject]}><Text style={s.buttonText}>Recusar</Text></Pressable>
              </View>
            </View>
          ))}
          <Text style={s.foot}>As aprovações só publicam profissionais após revisão administrativa. A MEDLINK não substitui a validação presencial dos documentos originais.</Text>
        </ScrollView>
      )}
    </View>
  );
}


export function ErrorBoundary({ error, retry }: { error: Error; retry: () => void }) {
  console.error('[MEDLINK admin render error]', error);
  return <View style={{flex:1,backgroundColor:theme.colors.background,justifyContent:'center',padding:24,gap:12}}>
    <Text style={{fontSize:20,fontWeight:'900',color:theme.colors.navy}}>Não foi possível abrir a Administração</Text>
    <Text style={{fontSize:12,color:theme.colors.muted}}>{error.message}</Text>
    <Pressable onPress={retry} style={{backgroundColor:theme.colors.blue,padding:14,borderRadius:12,alignItems:'center'}}><Text style={{color:'white',fontWeight:'900'}}>Tentar novamente</Text></Pressable>
  </View>;
}

const s=StyleSheet.create({
  page:{flex:1,backgroundColor:theme.colors.background,paddingTop:22},
  header:{flexDirection:'row',alignItems:'center',gap:14,paddingHorizontal:20,paddingBottom:16,borderBottomWidth:1,borderBottomColor:theme.colors.border},
  title:{fontSize:22,fontWeight:'900',color:theme.colors.navy},subtitle:{fontSize:11,color:theme.colors.muted,marginTop:3},
  content:{padding:18,paddingBottom:40},stats:{flexDirection:'row',gap:9,marginBottom:20},
  stat:{flex:1,backgroundColor:'white',borderWidth:1,borderColor:theme.colors.border,borderRadius:14,padding:13},
  statNumber:{fontSize:23,fontWeight:'900',color:theme.colors.blue},statLabel:{fontSize:10,color:theme.colors.muted,marginTop:4},
  section:{fontSize:10,fontWeight:'900',letterSpacing:1,color:'#8A9AAC',marginTop:18,marginBottom:9},
  card:{backgroundColor:'white',borderWidth:1,borderColor:theme.colors.border,borderRadius:15,padding:14,marginBottom:9},
  cardTitle:{fontSize:14,fontWeight:'900',color:theme.colors.navy},meta:{fontSize:11,color:theme.colors.text,marginTop:5},
  metaRow:{flexDirection:'row',alignItems:'center',flexWrap:'wrap'},metaLink:{fontSize:11,fontWeight:'800',color:theme.colors.blue},
  document:{fontSize:10,color:theme.colors.muted,marginTop:7},actions:{flexDirection:'row',gap:8,marginTop:13},
  button:{flex:1,alignItems:'center',padding:11,borderRadius:10},approve:{backgroundColor:theme.colors.blue},reject:{backgroundColor:'#FCEBEC'},
  buttonText:{fontSize:11,fontWeight:'900',color:theme.colors.navy},
  input:{backgroundColor:'#F7FAFD',borderWidth:1,borderColor:theme.colors.border,borderRadius:9,padding:10,color:theme.colors.text,marginTop:5},
  inputLabel:{fontSize:10,fontWeight:'800',color:theme.colors.muted,marginTop:9},
  toggle:{flexDirection:'row',alignItems:'center',gap:7,marginTop:10},empty:{fontSize:11,color:theme.colors.muted,padding:12,backgroundColor:'white',borderRadius:12},
  foot:{fontSize:10,lineHeight:15,color:theme.colors.muted,marginTop:18},center:{flex:1,alignItems:'center',justifyContent:'center',gap:10,backgroundColor:theme.colors.background},
  muted:{fontSize:12,color:theme.colors.muted},error:{margin:20,padding:16,backgroundColor:'#FCEBEC',borderRadius:12},errorText:{fontSize:12,color:'#9C2F36'},retry:{fontSize:12,fontWeight:'800',color:theme.colors.blue,marginTop:9},
});