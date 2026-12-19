import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Linking, Modal, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '@/lib/supabase';
import { theme } from '@/constants/theme';
import { registerPushDevice } from '@/lib/push';
import { ensurePermission } from '@/lib/permissions';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

type Contact = { id: string; contact_name: string; phone: string; relationship: string | null; is_primary: boolean };
type Preferences = { appointment_updates: boolean; health_reminders: boolean; product_updates: boolean; chat_updates: boolean; feed_updates: boolean };
const defaults: Preferences = { appointment_updates: true, health_reminders: false, product_updates: false, chat_updates: true, feed_updates: true };

export default function EmergencySettings() {
  const insets = useSafeAreaInsets();
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [prefs, setPrefs] = useState<Preferences>(defaults);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savingKey, setSavingKey] = useState<keyof Preferences | null>(null);
  const [sendingTest, setSendingTest] = useState(false);
  const [modal, setModal] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [relation, setRelation] = useState('');
  const [primary, setPrimary] = useState(false);

  const load = useCallback(async () => {
    const client = supabase;
    if (!client) { setLoading(false); return; }
    setLoading(true);
    const { data: auth, error: authError } = await client.auth.getUser();
    if (authError || !auth.user) { setLoading(false); Alert.alert('Sessão necessária', 'Entre na sua conta.'); return; }
    const [c, p] = await Promise.all([
      client.from('emergency_contacts').select('id,contact_name,phone,relationship,is_primary').order('is_primary', { ascending: false }).order('contact_name'),
      client.from('notification_preferences').select('appointment_updates,health_reminders,product_updates,chat_updates,feed_updates').eq('user_id', auth.user.id).maybeSingle(),
    ]);
    if (c.error || p.error) Alert.alert('Erro', 'Não foi possível carregar as configurações.');
    else { setContacts((c.data ?? []) as Contact[]); setPrefs(p.data ? p.data as Preferences : defaults); }
    setLoading(false);
  }, []);
  useEffect(() => { void load(); }, [load]);

  async function sendTestNotification() {
    if (!supabase) return;
    setSendingTest(true);
    try {
      const { data: authData, error: authError } = await supabase.auth.getUser();
      if (authError || !authData.user) {
        Alert.alert('Sessão necessária', 'Entre novamente para testar as notificações.');
        return;
      }

      const permission = await ensurePermission('notificacoes');
      if (permission !== 'concedida') {
        Alert.alert(
          permission === 'bloqueada' ? 'Permissão bloqueada' : 'Sem permissão',
          permission === 'bloqueada'
            ? 'Active as notificações nas definições do Android para continuar.'
            : 'Autorize as notificações para este dispositivo e tente novamente.',
          permission === 'bloqueada'
            ? [
                { text: 'Cancelar', style: 'cancel' },
                { text: 'Abrir definições', onPress: () => void Linking.openSettings() },
              ]
            : [{ text: 'OK' }],
        );
        return;
      }

      const registration = await registerPushDevice(authData.user.id, { force: true });
      if (!registration.ok) {
        if (registration.reason === 'permission') {
          Alert.alert('Sem permissão', registration.message);
        } else if (registration.reason === 'database_error' || registration.reason === 'unsupported') {
          Alert.alert('Falha do serviço push', registration.message);
        } else {
          Alert.alert(
            'Sem token push',
            'Este dispositivo ainda não conseguiu registar um token push nativo. ' + registration.message,
          );
        }
        return;
      }

      const { data, error } = await supabase.functions.invoke('send-medlink-push', {
        body: { action: 'test' },
      });

      if (error) {
        const context = (error as any).context;
        const status = context?.status;
        let details: any = data;
        try {
          if (!details && typeof context?.clone === 'function') {
            details = await context.clone().json();
          } else if (!details && typeof context?.json === 'function') {
            details = await context.json();
          }
        } catch {
          // Keep the error message returned by the client.
        }

        console.error('[MEDLINK push test] Edge Function failed:', {
          status,
          message: error.message,
          details,
        });

        if (status === 409 || /no registered device token/i.test(details?.error ?? '')) {
          Alert.alert('Sem token push', details?.error ?? 'Registe este dispositivo antes de enviar o teste.');
        } else {
          Alert.alert('Falha do serviço push', details?.error ?? error.message ?? 'O serviço não conseguiu enviar a notificação.');
        }
        return;
      }

      if (data?.error || Number(data?.accepted ?? 0) < 1 || data?.failures?.length) {
        console.error('[MEDLINK push test] Push provider rejected the notification:', data);
        Alert.alert(
          'Falha do serviço push',
          data?.error ?? data?.failures?.[0]?.message ?? 'O serviço não aceitou a notificação.',
        );
        return;
      }

      Alert.alert(
        'Pedido aceite',
        'O serviço push aceitou a notificação. Confirme se chegou ao telemóvel; a aceitação do pedido não substitui a confirmação de entrega.',
      );
    } catch (error) {
      console.error('[MEDLINK push test] unexpected failure:', error);
      Alert.alert(
        'Falha do serviço push',
        error instanceof Error ? error.message : 'O serviço não conseguiu concluir o teste.',
      );
    } finally {
      setSendingTest(false);
    }
  }

  function openNew() { setEditId(null); setName(''); setPhone(''); setRelation(''); setPrimary(contacts.length === 0); setModal(true); }
  function openEdit(c: Contact) { setEditId(c.id); setName(c.contact_name); setPhone(c.phone); setRelation(c.relationship ?? ''); setPrimary(c.is_primary); setModal(true); }

  async function saveContact() {
    const client = supabase;
    if (!client) return;
    if (name.trim().length < 2 || !/^\+?[0-9][0-9 ()-]{5,24}$/.test(phone.trim())) {
      Alert.alert('Dados inválidos', 'Informe o nome e um número de telefone válido.'); return;
    }
    setSaving(true);
    const { data: auth, error: authError } = await client.auth.getUser();
    if (authError || !auth.user) { setSaving(false); Alert.alert('Sessão necessária', 'Entre novamente.'); return; }
    if (primary) {
      const { error } = await client.from('emergency_contacts').update({ is_primary: false }).eq('user_id', auth.user.id);
      if (error) { setSaving(false); Alert.alert('Erro', 'Não foi possível actualizar o contacto principal.'); return; }
    }
    const values = { contact_name: name.trim(), phone: phone.trim(), relationship: relation.trim() || null, is_primary: primary };
    const result = editId
      ? await client.from('emergency_contacts').update(values).eq('id', editId)
      : await client.from('emergency_contacts').insert({ ...values, user_id: auth.user.id });
    setSaving(false);
    if (result.error) { Alert.alert('Erro', 'Não foi possível guardar o contacto.'); return; }
    setModal(false); await load();
  }

  function removeContact(id: string) {
    const client = supabase; if (!client) return;
    Alert.alert('Remover contacto', 'Deseja remover este contacto?', [
      { text: 'Manter', style: 'cancel' },
      { text: 'Remover', style: 'destructive', onPress: async () => {
        const { error } = await client.from('emergency_contacts').delete().eq('id', id);
        if (error) Alert.alert('Erro', 'Não foi possível remover o contacto.');
        await load();
      } },
    ]);
  }

  async function call(c: Contact) {
    const url = `tel:${c.phone.replace(/[^+0-9]/g, '')}`;
    try { if (await Linking.canOpenURL(url)) await Linking.openURL(url); else Alert.alert('Chamada indisponível', 'Este dispositivo não permite chamadas.'); }
    catch { Alert.alert('Erro', 'Não foi possível abrir o telefone.'); }
  }

  async function setPreference(key: keyof Preferences, value: boolean) {
    const client = supabase; if (!client) return;
    const previous = prefs, next = { ...prefs, [key]: value };
    setPrefs(next); setSavingKey(key);
    const { data: auth, error: authError } = await client.auth.getUser();
    if (authError || !auth.user) { setPrefs(previous); setSavingKey(null); Alert.alert('Sessão necessária', 'Entre novamente.'); return; }
    const { error } = await client.from('notification_preferences').upsert({ user_id: auth.user.id, ...next }, { onConflict: 'user_id' });
    setSavingKey(null);
    if (error) {
      setPrefs(previous);
      console.error('[MEDLINK preferences] save failed:', {
        code: error.code,
        message: error.message,
        details: error.details,
        hint: error.hint,
      });
      Alert.alert('Erro ao guardar preferência', error.message || 'Não foi possível guardar a preferência.');
      return;
    }
    if (value) await registerPushDevice(auth.user.id);
  }

  return <View style={[s.page, { paddingTop: insets.top }]}>
    <ScrollView contentContainerStyle={s.content}>
      <Text style={s.eyebrow}>SEGURANÇA PESSOAL</Text>
      <Text style={s.title}>Emergência e alertas</Text>
      <Text style={s.subtitle}>Contactos de confiança e preferências da sua conta.</Text>
      <View style={s.warning}><Ionicons name="alert-circle-outline" size={20} color="#9C3D45"/><Text style={s.warningText}>Em perigo imediato, contacte os serviços de emergência locais ou dirija-se à unidade de saúde mais próxima. A MEDLINK não é um serviço de despacho de emergência.</Text></View>
      <View style={s.sectionHead}><View style={{flex:1}}><Text style={s.section}>Contactos de emergência</Text><Text style={s.caption}>Guarde pessoas que poderá contactar rapidamente.</Text></View><Pressable style={s.add} onPress={openNew}><Ionicons name="add" size={17} color="white"/><Text style={s.addText}>Adicionar</Text></Pressable></View>
      {loading ? <ActivityIndicator color={theme.colors.blue} style={{margin:25}}/> : contacts.length === 0 ? <View style={s.empty}><Ionicons name="people-outline" size={26} color={theme.colors.blue}/><Text style={s.emptyTitle}>Sem contactos guardados</Text><Text style={s.caption}>Adicione alguém de confiança. Não adicionamos números automaticamente.</Text></View> : contacts.map(c => <View key={c.id} style={s.contact}>
        <View style={s.personIcon}><Ionicons name="person-outline" size={19} color={theme.colors.blue}/></View>
        <View style={{flex:1}}><View style={s.nameLine}><Text style={s.contactName}>{c.contact_name}</Text>{c.is_primary && <Text style={s.primary}>PRINCIPAL</Text>}</View><Text style={s.phone}>{c.phone}</Text>{!!c.relationship && <Text style={s.caption}>{c.relationship}</Text>}
          <View style={s.actions}><Pressable style={s.call} onPress={() => void call(c)}><Ionicons name="call-outline" size={14} color="white"/><Text style={s.callText}>Ligar</Text></Pressable><Pressable onPress={() => openEdit(c)}><Ionicons name="create-outline" size={19} color={theme.colors.blue}/></Pressable><Pressable onPress={() => removeContact(c.id)}><Ionicons name="trash-outline" size={18} color={theme.colors.danger}/></Pressable></View>
        </View>
      </View>)}
      <View style={s.separator}/>
      <Text style={s.section}>Preferências de notificações</Text>
      <Text style={s.caption}>As suas escolhas ficam guardadas na sua conta.</Text>
      <View style={s.prefCard}>
        {([
          ['appointment_updates','Actualizações de consultas','Alterações aos seus pedidos'],
          ['health_reminders','Lembretes de saúde','Lembretes que decidir configurar'],
          ['product_updates','Novidades da MEDLINK','Novas funcionalidades'],
          ['chat_updates','Mensagens privadas','Alertas quando receber uma mensagem privada'],
          ['feed_updates','Comentários e respostas','Alertas sobre interacções nas suas publicações'],
        ] as const).map(([key,label,desc]) => <View key={key} style={s.prefRow}><View style={{flex:1}}><Text style={s.prefTitle}>{label}</Text><Text style={s.caption}>{desc}</Text></View>{savingKey === key ? <ActivityIndicator color={theme.colors.blue}/> : <Switch value={prefs[key]} onValueChange={v => void setPreference(key,v)}/>}</View>)}
      </View>
      <Pressable style={s.testPush} onPress={() => void sendTestNotification()} disabled={sendingTest}>{sendingTest ? <ActivityIndicator color="white"/> : <><Ionicons name="notifications-outline" size={16} color="white"/><Text style={s.testPushText}>Enviar notificação de teste</Text></>}</Pressable>
      <Text style={s.note}>O teste confirma a aceitação pelo serviço push. A entrega final deve ser confirmada no telemóvel.</Text>
    </ScrollView>
    <Modal visible={modal} transparent animationType="slide" onRequestClose={() => setModal(false)}><View style={s.backdrop}><View style={s.modalCard}>
      <View style={s.modalHead}><Text style={s.modalTitle}>{editId ? 'Editar contacto' : 'Novo contacto'}</Text><Pressable onPress={() => setModal(false)}><Ionicons name="close" size={23} color={theme.colors.muted}/></Pressable></View>
      <Text style={s.label}>Nome</Text><TextInput value={name} onChangeText={setName} style={s.input} placeholder="Nome do contacto" maxLength={100}/>
      <Text style={s.label}>Telefone</Text><TextInput value={phone} onChangeText={setPhone} style={s.input} placeholder="+244 9XX XXX XXX" keyboardType="phone-pad" maxLength={30}/>
      <Text style={s.label}>Relação (opcional)</Text><TextInput value={relation} onChangeText={setRelation} style={s.input} placeholder="Familiar, amigo…" maxLength={60}/>
      <Pressable style={s.primaryToggle} onPress={() => setPrimary(!primary)}><Ionicons name={primary ? 'checkbox' : 'square-outline'} size={19} color={theme.colors.blue}/><Text style={s.caption}>Definir como contacto principal</Text></Pressable>
      <Pressable style={s.save} onPress={() => void saveContact()} disabled={saving}>{saving ? <ActivityIndicator color="white"/> : <Text style={s.saveText}>Guardar contacto</Text>}</Pressable>
    </View></View></Modal>
  </View>;
}

const s = StyleSheet.create({
 page:{flex:1,backgroundColor:theme.colors.background},content:{padding:20,paddingTop:24,paddingBottom:36},
 eyebrow:{fontSize:9,fontWeight:'900',letterSpacing:1.2,color:theme.colors.blue},title:{fontSize:23,fontWeight:'900',color:theme.colors.navy,marginTop:4},subtitle:{fontSize:11,color:theme.colors.muted,marginTop:5,marginBottom:15},
 warning:{flexDirection:'row',alignItems:'center',gap:9,backgroundColor:'#FCEEEF',padding:12,borderRadius:13},warningText:{flex:1,fontSize:10,lineHeight:15,color:'#8C4148'},
 sectionHead:{flexDirection:'row',alignItems:'center',marginTop:22,marginBottom:10},section:{fontSize:15,fontWeight:'900',color:theme.colors.navy},caption:{fontSize:10,lineHeight:15,color:theme.colors.muted,marginTop:4},
 add:{flexDirection:'row',alignItems:'center',gap:3,backgroundColor:theme.colors.blue,paddingHorizontal:10,paddingVertical:8,borderRadius:10},addText:{fontSize:10,fontWeight:'900',color:'white'},
 empty:{alignItems:'center',backgroundColor:'white',borderWidth:1,borderColor:theme.colors.border,borderRadius:15,padding:20},emptyTitle:{fontSize:12,fontWeight:'900',color:theme.colors.navy,marginTop:8},
 contact:{flexDirection:'row',gap:11,backgroundColor:'white',borderWidth:1,borderColor:theme.colors.border,borderRadius:15,padding:13,marginBottom:9},personIcon:{width:39,height:39,borderRadius:13,backgroundColor:theme.colors.blueLight,alignItems:'center',justifyContent:'center'},nameLine:{flexDirection:'row',alignItems:'center',gap:7,flexWrap:'wrap'},contactName:{fontSize:12,fontWeight:'900',color:theme.colors.navy},primary:{fontSize:8,fontWeight:'900',color:theme.colors.blue,backgroundColor:theme.colors.blueLight,paddingHorizontal:7,paddingVertical:3,borderRadius:10},phone:{fontSize:11,color:theme.colors.text,marginTop:4},actions:{flexDirection:'row',alignItems:'center',gap:16,marginTop:10},call:{flexDirection:'row',alignItems:'center',gap:5,backgroundColor:theme.colors.success,paddingHorizontal:10,paddingVertical:7,borderRadius:9},callText:{fontSize:10,fontWeight:'900',color:'white'},
 separator:{height:1,backgroundColor:theme.colors.border,marginVertical:20},prefCard:{backgroundColor:'white',borderWidth:1,borderColor:theme.colors.border,borderRadius:15,paddingHorizontal:13,marginTop:9},prefRow:{flexDirection:'row',alignItems:'center',gap:12,paddingVertical:13,borderBottomWidth:1,borderBottomColor:theme.colors.border},prefTitle:{fontSize:11,fontWeight:'800',color:theme.colors.text},note:{fontSize:9,lineHeight:14,color:theme.colors.muted,marginTop:10},testPush:{flexDirection:'row',alignItems:'center',justifyContent:'center',gap:8,backgroundColor:theme.colors.blue,borderRadius:12,padding:13,marginTop:14},testPushText:{fontSize:11,fontWeight:'900',color:'white'},
 backdrop:{flex:1,justifyContent:'flex-end',backgroundColor:'rgba(10,25,45,0.48)'},modalCard:{backgroundColor:'white',borderTopLeftRadius:22,borderTopRightRadius:22,padding:20,paddingBottom:30},modalHead:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',marginBottom:12},modalTitle:{fontSize:16,fontWeight:'900',color:theme.colors.navy},label:{fontSize:10,fontWeight:'800',color:theme.colors.text,marginTop:11,marginBottom:6},input:{backgroundColor:theme.colors.background,borderWidth:1,borderColor:theme.colors.border,borderRadius:11,padding:11,fontSize:12,color:theme.colors.text},primaryToggle:{flexDirection:'row',alignItems:'center',gap:8,marginTop:14},save:{backgroundColor:theme.colors.blue,borderRadius:12,padding:14,alignItems:'center',marginTop:17},saveText:{fontSize:12,fontWeight:'900',color:'white'}
});
