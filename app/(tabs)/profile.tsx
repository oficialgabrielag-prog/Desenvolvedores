import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { router } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '@/lib/supabase';
import { theme } from '@/constants/theme';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export default function Profile() {
  const insets = useSafeAreaInsets();
  const [name, setName] = useState('Utilizador MEDLINK');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editing, setEditing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  // Public profile fields are persisted through the authenticated MEDLINK social function.
  const [publicRole,setPublicRole]=useState('');
  const [publicBio,setPublicBio]=useState('');
  const [publicProvince,setPublicProvince]=useState('');
  const [publicMunicipality,setPublicMunicipality]=useState('');
  const [publicAvatar,setPublicAvatar]=useState('');

  const loadProfile = useCallback(async () => {
    if (!supabase) {
      setLoading(false);
      return;
    }
    const { data: authData } = await supabase.auth.getUser();
    const user = authData.user;
    if (!user) {
      setLoading(false);
      return;
    }

    setEmail(user.email ?? '');
    const { data: adminAccess } = await supabase.functions.invoke('medlink-admin', { body: { action: 'whoami' } });
    setIsAdmin(adminAccess?.isAdmin === true);
    const { data: profile, error } = await supabase
      .from('profiles')
      .select('full_name,phone')
      .eq('id', user.id)
      .maybeSingle();

    const fullName = !error && profile?.full_name
      ? profile.full_name
      : (typeof user.user_metadata?.full_name === 'string' ? user.user_metadata.full_name : '');
    const mobile = !error && profile?.phone
      ? profile.phone
      : (typeof user.user_metadata?.phone === 'string' ? user.user_metadata.phone : '');

    setName(fullName || 'Utilizador MEDLINK');
    setPhone(mobile);
    setEditName(fullName);
    setEditPhone(mobile);
    const {data:publicProfile}=await supabase.from('medlink_public_profiles').select('avatar_url,role,bio,province,municipality').eq('user_id',user.id).maybeSingle();
    setPublicAvatar(publicProfile?.avatar_url??'');
    setPublicRole(publicProfile?.role??'');
    setPublicBio(publicProfile?.bio??'');
    setPublicProvince(publicProfile?.province??'');
    setPublicMunicipality(publicProfile?.municipality??'');
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadProfile();
  }, [loadProfile]);


  async function chooseAvatar() {
    if (!supabase || uploadingAvatar) return;
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert('Acesso à galeria', 'Autorize o acesso às fotografias para escolher uma imagem de perfil.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.82,
    });
    if (result.canceled || !result.assets?.[0]) return;
    const asset = result.assets[0];
    const mimeType = asset.mimeType || 'image/jpeg';
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(mimeType)) {
      Alert.alert('Formato não suportado', 'Escolha uma fotografia JPG, PNG ou WEBP.');
      return;
    }
    setUploadingAvatar(true);
    try {
      const { data: authData, error: authError } = await supabase.auth.getUser();
      if (authError || !authData.user) throw new Error('A sessão expirou. Entre novamente.');
      const response = await fetch(asset.uri);
      const blob = await response.blob();
      if (blob.size > 5 * 1024 * 1024) throw new Error('A fotografia deve ter no máximo 5 MB.');
      const extension = mimeType === 'image/png' ? 'png' : mimeType === 'image/webp' ? 'webp' : 'jpg';
      const path = authData.user.id + '/avatar.' + extension;
      const { error: uploadError } = await supabase.storage.from('medlink-avatars').upload(path, blob, {
        upsert: true,
        contentType: mimeType,
        cacheControl: '3600',
      });
      if (uploadError) throw uploadError;
      const { data: publicUrl } = supabase.storage.from('medlink-avatars').getPublicUrl(path);
      setPublicAvatar(publicUrl.publicUrl + '?v=' + Date.now());
      Alert.alert('Fotografia carregada', 'A fotografia foi carregada. Toque em Guardar alterações para publicar no seu perfil.');
    } catch (cause) {
      Alert.alert('Falha no carregamento', cause instanceof Error ? cause.message : 'Não foi possível carregar a fotografia.');
    } finally {
      setUploadingAvatar(false);
    }
  }

  async function saveProfile() {
    const fullName = editName.trim();
    const mobile = editPhone.trim();
    if (fullName.length < 3) {
      Alert.alert('Nome inválido', 'Informe o seu nome completo.');
      return;
    }
    if (!supabase) {
      Alert.alert('Serviço indisponível', 'Não foi possível ligar ao servidor.');
      return;
    }

    setSaving(true);
    const { data: authData, error: authError } = await supabase.auth.getUser();
    if (authError || !authData.user) {
      setSaving(false);
      Alert.alert('Sessão expirada', 'Entre novamente na sua conta para actualizar o perfil.');
      return;
    }

    const { error: profileError } = await supabase
      .from('profiles')
      .update({ full_name: fullName, phone: mobile || null, updated_at: new Date().toISOString() })
      .eq('id', authData.user.id);

    if (profileError) {
      setSaving(false);
      Alert.alert('Não foi possível guardar', 'Os seus dados não foram alterados. Tente novamente.');
      return;
    }

    const {data:publicSave,error:publicError}=await supabase.functions.invoke('medlink-social',{body:{action:'save_public_profile',avatar_url:publicAvatar,role:publicRole,bio:publicBio,province:publicProvince,municipality:publicMunicipality}});
    if(publicError||publicSave?.error){
      setSaving(false);
      Alert.alert('Dados pessoais guardados','O perfil público não foi actualizado: '+(publicSave?.error??publicError?.message??'erro desconhecido'));
      return;
    }
    const { error: metadataError } = await supabase.auth.updateUser({
      data: { full_name: fullName, phone: mobile },
    });

    setName(fullName);
    setPhone(mobile);
    setSaving(false);
    setEditing(false);

    if (metadataError) {
      Alert.alert('Perfil guardado', 'Os dados foram guardados. Algumas informações da sessão poderão actualizar após voltar a entrar.');
    } else {
      Alert.alert('Perfil actualizado', 'As suas informações foram guardadas com sucesso.');
    }
  }

  async function logout() {
    if (!supabase) return;
    const { error } = await supabase.auth.signOut();
    if (error) return Alert.alert('Erro', error.message);
    router.replace('/(auth)/welcome');
  }

  return (
    <ScrollView style={s.page} contentContainerStyle={[s.pageContent,{paddingTop:insets.top+14}] } showsVerticalScrollIndicator={false}>
      <Text style={s.title}>O meu perfil</Text>
      {loading ? (
        <View style={s.loading}>
          <ActivityIndicator size="large" color={theme.colors.blue} />
          <Text style={s.muted}>A carregar o seu perfil…</Text>
        </View>
      ) : (
        <>
          <View style={s.profile}>
            {publicAvatar ? <Image source={{ uri: publicAvatar }} style={s.avatar} /> : <View style={s.avatar}>
              <Ionicons name="person" size={30} color={theme.colors.blue} />
            </View>}
            <Text style={s.name}>{name}</Text>
            <Text style={s.email}>{email || 'Conta não autenticada'}</Text>
            {!!phone && <Text style={s.phone}>{phone}</Text>}
            <Pressable style={s.editButton} onPress={() => {
              setEditName(name === 'Utilizador MEDLINK' ? '' : name);
              setEditPhone(phone);
              setEditing(true);
            }}>
              <Ionicons name="create-outline" size={16} color="white" />
              <Text style={s.editButtonText}>Editar dados pessoais</Text>
            </Pressable>
          </View>

          <Pressable onPress={() => router.push('/(tabs)/more' as any)} style={[s.row,{marginBottom:12}]}>
            <Ionicons name="grid-outline" size={20} color={theme.colors.blue}/>
            <View style={s.rowContent}><Text style={s.rowText}>Mais serviços e ferramentas</Text><Text style={s.rowDetail}>Serviços, profissionais, agenda e outras áreas</Text></View>
            <Ionicons name="chevron-forward" size={17} color="#A0ADBC"/>
          </Pressable>
          <Text style={s.label}>INFORMAÇÕES PESSOAIS</Text>
          {[
            ['person-outline', 'Dados pessoais', 'Edite o seu nome e telefone'],
            ['people-outline', 'Encontrar pessoas', 'Pesquisar membros e enviar pedidos de amizade'],
            ['notifications-outline', 'Notificações', 'Consultar alertas e actualizações da sua conta'],
            ['document-text-outline', 'Passaporte de saúde', 'Consultar e gerir os seus registos'],
            ['shield-checkmark-outline', 'Emergência e notificações', 'Gerir contactos e preferências de alertas'],
            ['card-outline', 'Planos e pagamentos', 'Consultar planos, enviar comprovativo e acompanhar activação'],
          ].map(([icon, label, detail]) => (
            <Pressable key={label} onPress={label === 'Passaporte de saúde' ? () => router.push('/(tabs)/health-passport' as any) : label === 'Emergência e notificações' ? () => router.push('/(tabs)/emergency-settings' as any) : label === 'Planos e pagamentos' ? () => router.push('/(tabs)/plans' as any) : label === 'Encontrar pessoas' ? () => router.push('/(tabs)/people' as any) : label === 'Notificações' ? () => router.push('/(tabs)/notifications' as any) : label === 'Dados pessoais' ? () => { setEditName(name); setEditPhone(phone); setEditing(true); } : undefined} style={s.row}>
              <Ionicons name={icon as any} size={19} color={theme.colors.blue} />
              <View style={s.rowContent}>
                <Text style={s.rowText}>{label}</Text>
                <Text style={s.rowDetail}>{detail}</Text>
              </View>
              <Ionicons name="chevron-forward" size={17} color="#A0ADBC" />
            </Pressable>
          ))}

          {isAdmin && (
            <Pressable onPress={() => router.push('/(tabs)/admin' as any)} style={s.row}>
              <Ionicons name="shield-checkmark" size={19} color={theme.colors.blue} />
              <View style={s.rowContent}>
                <Text style={s.rowText}>Administração MEDLINK</Text>
                <Text style={s.rowDetail}>Gestão completa de utilizadores, verificações, consultas, planos e pagamentos</Text>
              </View>
              <Ionicons name="chevron-forward" size={17} color="#A0ADBC" />
            </Pressable>
          )}

          <Pressable onPress={logout} style={s.logout}>
            <Ionicons name="log-out-outline" size={18} color={theme.colors.danger} />
            <Text style={s.logoutText}>Terminar sessão</Text>
          </Pressable>
          <Text style={s.version}>MEDLINK Angola · Versão 1.0.4</Text>
        </>
      )}

      <Modal visible={editing} transparent animationType="slide" onRequestClose={() => setEditing(false)}>
        <View style={s.modalBackdrop}>
          <View style={s.modalCard}>
            <View style={s.modalHeader}>
              <Text style={s.modalTitle}>Editar dados pessoais</Text>
              <Pressable onPress={() => setEditing(false)} hitSlop={10}>
                <Ionicons name="close" size={23} color={theme.colors.muted} />
              </Pressable>
            </View>
            <Text style={s.inputLabel}>Nome completo</Text>
            <TextInput
              value={editName}
              onChangeText={setEditName}
              placeholder="O seu nome completo"
              autoCapitalize="words"
              style={s.input}
              maxLength={160}
            />
            <Text style={s.inputLabel}>Telefone</Text>
            <TextInput
              value={editPhone}
              onChangeText={setEditPhone}
              placeholder="+244 9XX XXX XXX"
              keyboardType="phone-pad"
              style={s.input}
              maxLength={30}
            />
            <Text style={s.inputLabel}>Função pública (opcional)</Text>
            <TextInput value={publicRole} onChangeText={setPublicRole} placeholder="Ex.: Médico, Enfermeiro, Paciente" style={s.input} maxLength={100}/>
            <Text style={s.inputLabel}>Biografia</Text>
            <TextInput value={publicBio} onChangeText={setPublicBio} placeholder="Apresente-se brevemente" style={[s.input,{minHeight:72,textAlignVertical:'top'}]} multiline maxLength={500}/>
            <Text style={s.inputLabel}>Província</Text>
            <TextInput value={publicProvince} onChangeText={setPublicProvince} placeholder="Província" style={s.input} maxLength={100}/>
            <Text style={s.inputLabel}>Município</Text>
            <TextInput value={publicMunicipality} onChangeText={setPublicMunicipality} placeholder="Município" style={s.input} maxLength={100}/>
            <Text style={s.inputLabel}>Fotografia de perfil</Text>
            <View style={s.avatarActions}>
              <Pressable style={s.chooseAvatarButton} onPress={() => void chooseAvatar()} disabled={uploadingAvatar}>
                {uploadingAvatar ? <ActivityIndicator color="white" size="small" /> : <Ionicons name="image-outline" size={17} color="white" />}
                <Text style={s.chooseAvatarText}>{uploadingAvatar ? 'A carregar…' : 'Escolher na galeria'}</Text>
              </Pressable>
              {!!publicAvatar && <Pressable style={s.removeAvatarButton} onPress={() => setPublicAvatar('')}>
                <Ionicons name="trash-outline" size={16} color={theme.colors.danger} />
                <Text style={s.removeAvatarText}>Remover</Text>
              </Pressable>}
            </View>
            {!!publicAvatar && <Image source={{ uri: publicAvatar }} style={s.avatarPreview} />}
            <Text style={s.emailNote}>O endereço de email não pode ser alterado nesta opção. Os campos acima serão visíveis no seu perfil público.</Text>
            <Pressable style={[s.saveButton, saving && s.disabled]} onPress={saveProfile} disabled={saving}>
              {saving ? <ActivityIndicator color="white" /> : <Text style={s.saveButtonText}>Guardar alterações</Text>}
            </Pressable>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: theme.colors.background },
  pageContent: { paddingHorizontal: 21, paddingTop: 24, paddingBottom: 42 },
  title: { fontSize: 25, fontWeight: '900', color: theme.colors.navy },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 },
  muted: { fontSize: 12, color: theme.colors.muted },
  profile: { alignItems: 'center', backgroundColor: 'white', borderWidth: 1, borderColor: theme.colors.border, borderRadius: 20, padding: 22, marginTop: 20 },
  avatar: { width: 70, height: 70, borderRadius: 24, backgroundColor: theme.colors.blueLight, alignItems: 'center', justifyContent: 'center' },
  avatarActions: { flexDirection: 'row', alignItems: 'center', gap: 9, flexWrap: 'wrap' },
  chooseAvatarButton: { flexDirection: 'row', alignItems: 'center', gap: 7, backgroundColor: theme.colors.blue, borderRadius: 11, paddingHorizontal: 13, paddingVertical: 11 },
  chooseAvatarText: { color: 'white', fontSize: 11, fontWeight: '800' },
  removeAvatarButton: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 10 },
  removeAvatarText: { color: theme.colors.danger, fontSize: 11, fontWeight: '800' },
  avatarPreview: { width: 72, height: 72, borderRadius: 20, marginTop: 10, alignSelf: 'flex-start' },
  name: { fontSize: 17, fontWeight: '900', color: theme.colors.navy, marginTop: 12 },
  email: { fontSize: 12, color: theme.colors.muted, marginTop: 4 },
  phone: { fontSize: 12, color: theme.colors.text, marginTop: 5 },
  editButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, backgroundColor: theme.colors.blue, borderRadius: 11, paddingHorizontal: 15, paddingVertical: 10, marginTop: 15 },
  editButtonText: { fontSize: 11, fontWeight: '900', color: 'white' },
  label: { fontSize: 10, fontWeight: '900', letterSpacing: 1.2, color: '#93A0AF', marginTop: 27, marginBottom: 10 },
  row: { minHeight: 76, flexDirection: 'row', alignItems: 'center', gap: 13, backgroundColor: 'white', padding: 16, borderRadius: 15, marginBottom: 10, borderWidth: 1, borderColor: theme.colors.border },
  rowContent: { flex: 1 },
  rowText: { fontSize: 13, fontWeight: '700', color: theme.colors.text },
  rowDetail: { fontSize: 10, color: theme.colors.muted, marginTop: 3 },
  logout: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, padding: 16, borderRadius: 14, backgroundColor: '#FFF1F1', marginTop: 24 },
  logoutText: { fontSize: 13, fontWeight: '900', color: theme.colors.danger },
  version: { fontSize: 10, color: '#A0ADBC', textAlign: 'center', marginTop: 24 },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(10,25,45,0.48)', justifyContent: 'flex-end' },
  modalCard: { backgroundColor: 'white', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 22, paddingBottom: 34 },
  modalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 18 },
  modalTitle: { fontSize: 18, fontWeight: '900', color: theme.colors.navy },
  inputLabel: { fontSize: 12, fontWeight: '800', color: theme.colors.text, marginBottom: 7, marginTop: 10 },
  input: { backgroundColor: theme.colors.background, borderWidth: 1, borderColor: theme.colors.border, borderRadius: 12, padding: 13, color: theme.colors.text },
  emailNote: { fontSize: 10, color: theme.colors.muted, marginTop: 10 },
  saveButton: { backgroundColor: theme.colors.blue, borderRadius: 13, padding: 15, alignItems: 'center', marginTop: 20 },
  saveButtonText: { color: 'white', fontSize: 13, fontWeight: '900' },
  disabled: { opacity: 0.65 },
});
