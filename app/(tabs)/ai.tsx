import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  PermissionsAndroid,
  Platform,
  Pressable,
  ScrollView,
  type ScrollViewInstance,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AudioSession } from '@livekit/react-native';
import { Room, RoomEvent } from 'livekit-client';
import { supabase } from '@/lib/supabase';
import { theme } from '@/constants/theme';

type ChatMessage = {
  id: string;
  role: 'user' | 'assistant' | 'system';
  text: string;
};

export default function MedlinkBrainScreen() {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'system',
      text: 'Sou o MEDLINK Brain. Posso conversar por texto ou voz e ajudar com informação geral de saúde. Não faço diagnósticos nem prescrevo tratamentos.',
    },
  ]);
  const [connected, setConnected] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [microphoneEnabled, setMicrophoneEnabled] = useState(true);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const roomRef = useRef<Room | null>(null);
  const scrollRef = useRef<ScrollViewInstance>(null);

  const appendMessage = (message: ChatMessage) => {
    setMessages(current => [...current.slice(-79), message]);
    requestAnimationFrame(() => scrollRef.current?.scrollToEnd({ animated: true }));
  };

  async function requestMicrophonePermission() {
    if (Platform.OS !== 'android') return true;
    const result = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO);
    return result === PermissionsAndroid.RESULTS.GRANTED;
  }

  async function startSession() {
    if (connecting || connected) return;
    if (!supabase) {
      setError('A ligação segura ao MEDLINK não está configurada.');
      return;
    }

    setConnecting(true);
    setError('');
    let room: Room | null = null;
    let audioStarted = false;

    try {
      const permissionGranted = await requestMicrophonePermission();
      if (!permissionGranted) throw new Error('Permita o acesso ao microfone para iniciar a conversa por voz.');

      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      if (sessionError || !sessionData.session) {
        throw new Error('Inicie sessão no MEDLINK antes de conversar com o MEDLINK Brain.');
      }

      const { data, error: tokenError } = await supabase.functions.invoke('medlink-livekit-token', { body: {} });
      if (tokenError) throw new Error(tokenError.message || 'Não foi possível obter uma sessão segura.');
      if (!data?.server_url || !data?.participant_token) {
        throw new Error(data?.error || 'O servidor de voz ainda não está configurado.');
      }

      await AudioSession.startAudioSession();
      audioStarted = true;

      room = new Room();
      room.registerTextStreamHandler('lk.transcription', async (reader, participantInfo) => {
        try {
          const transcript = (await reader.readAll()).trim();
          if (!transcript) return;
          const isLocalUser = participantInfo.identity === room?.localParticipant.identity;
          appendMessage({
            id: `transcript-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            role: isLocalUser ? 'user' : 'assistant',
            text: transcript,
          });
        } catch {
          // A disconnected or interrupted text stream is intentionally ignored.
        }
      });

      room.on(RoomEvent.Disconnected, () => {
        setConnected(false);
        setMicrophoneEnabled(false);
        roomRef.current = null;
        void AudioSession.stopAudioSession();
      });

      await room.connect(data.server_url, data.participant_token);
      await room.localParticipant.setMicrophoneEnabled(true);
      roomRef.current = room;
      setConnected(true);
      setMicrophoneEnabled(true);
      appendMessage({
        id: `connected-${Date.now()}`,
        role: 'system',
        text: 'Ligação estabelecida. Pode falar ou escrever a sua pergunta.',
      });
    } catch (cause) {
      if (room) await room.disconnect().catch(() => undefined);
      if (audioStarted) await AudioSession.stopAudioSession().catch(() => undefined);
      const reason = cause instanceof Error ? cause.message : 'Não foi possível iniciar a ligação.';
      setError(reason);
    } finally {
      setConnecting(false);
    }
  }

  async function endSession() {
    const room = roomRef.current;
    roomRef.current = null;
    setConnected(false);
    setMicrophoneEnabled(false);
    if (room) {
      await room.localParticipant.setMicrophoneEnabled(false).catch(() => undefined);
      await room.disconnect().catch(() => undefined);
    }
    await AudioSession.stopAudioSession().catch(() => undefined);
  }

  async function toggleMicrophone() {
    const room = roomRef.current;
    if (!room) return;
    try {
      const next = !microphoneEnabled;
      await room.localParticipant.setMicrophoneEnabled(next);
      setMicrophoneEnabled(next);
    } catch {
      setError('Não foi possível alterar o estado do microfone.');
    }
  }

  async function sendMessage() {
    const text = draft.trim();
    const room = roomRef.current;
    if (!text || !room || sending) return;
    if (text.length > 1000) {
      setError('A mensagem ultrapassa o limite de 1.000 caracteres.');
      return;
    }

    setDraft('');
    setSending(true);
    setError('');
    appendMessage({ id: `user-${Date.now()}`, role: 'user', text });
    try {
      await room.localParticipant.sendText(text, { topic: 'lk.chat' });
    } catch {
      setError('A mensagem não foi enviada. Verifique a ligação e tente novamente.');
    } finally {
      setSending(false);
    }
  }

  useEffect(() => {
    return () => {
      const room = roomRef.current;
      roomRef.current = null;
      if (room) void room.disconnect();
      void AudioSession.stopAudioSession();
    };
  }, []);

  return (
    <KeyboardAvoidingView
      style={s.page}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 80 : 0}
    >
      <View style={s.header}>
        <View style={s.logo}><Ionicons name="sparkles" size={23} color="white" /></View>
        <View style={s.headerText}>
          <Text style={s.eyebrow}>ASSISTENTE DIGITAL DE SAÚDE</Text>
          <Text style={s.title}>MEDLINK Brain</Text>
          <View style={s.statusRow}>
            <View style={[s.dot, connected ? s.online : s.offline]} />
            <Text style={s.status}>{connecting ? 'A ligar ao LiveKit…' : connected ? 'Ligado · voz e texto' : 'Desligado'}</Text>
          </View>
        </View>
      </View>

      <View style={s.notice}>
        <Ionicons name="shield-checkmark-outline" size={18} color="#93610A" />
        <Text style={s.noticeText}>
          Informação geral de saúde. Não substitui um profissional, não diagnostica nem prescreve. Em emergência, procure assistência presencial imediata.
        </Text>
      </View>

      {!!error && (
        <View style={s.errorBox}>
          <Ionicons name="alert-circle-outline" size={17} color={theme.colors.danger} />
          <Text style={s.errorText}>{error}</Text>
        </View>
      )}

      <ScrollView
        ref={scrollRef}
        style={s.messages}
        contentContainerStyle={s.messagesContent}
        keyboardShouldPersistTaps="handled"
      >
        {messages.map(message => (
          <View key={message.id} style={[
            s.messageRow,
            message.role === 'user' ? s.userRow : s.assistantRow,
          ]}>
            {message.role !== 'user' && (
              <View style={s.smallLogo}><Ionicons name="sparkles" size={13} color={theme.colors.blue} /></View>
            )}
            <View style={[
              s.bubble,
              message.role === 'user' ? s.userBubble : message.role === 'system' ? s.systemBubble : s.assistantBubble,
            ]}>
              <Text style={[s.messageText, message.role === 'user' ? s.userText : s.assistantText]}>{message.text}</Text>
            </View>
          </View>
        ))}
      </ScrollView>

      <View style={s.controls}>
        {!connected ? (
          <Pressable style={[s.callButton, connecting && s.disabled]} onPress={startSession} disabled={connecting}>
            {connecting ? <ActivityIndicator color="white" /> : <Ionicons name="call" size={19} color="white" />}
            <Text style={s.callText}>{connecting ? 'A ligar…' : 'Iniciar conversa com MEDLINK Brain'}</Text>
          </Pressable>
        ) : (
          <View style={s.callActions}>
            <Pressable style={s.micButton} onPress={toggleMicrophone}>
              <Ionicons name={microphoneEnabled ? 'mic' : 'mic-off'} size={20} color={theme.colors.blue} />
              <Text style={s.actionText}>{microphoneEnabled ? 'Silenciar' : 'Activar microfone'}</Text>
            </Pressable>
            <Pressable style={s.endButton} onPress={endSession}>
              <Ionicons name="call" size={18} color="white" />
              <Text style={s.endText}>Terminar</Text>
            </Pressable>
          </View>
        )}
        <View style={s.composer}>
          <TextInput
            value={draft}
            onChangeText={setDraft}
            style={s.input}
            placeholder={connected ? 'Escreva uma pergunta…' : 'Inicie a ligação para conversar…'}
            placeholderTextColor="#8B9BAE"
            multiline
            maxLength={1000}
            editable={connected && !sending}
            accessibilityLabel="Mensagem para o MEDLINK Brain"
          />
          <Pressable
            onPress={sendMessage}
            disabled={!connected || !draft.trim() || sending}
            style={[s.sendButton, (!connected || !draft.trim() || sending) && s.disabled]}
            accessibilityRole="button"
            accessibilityLabel="Enviar mensagem"
          >
            {sending ? <ActivityIndicator color="white" size="small" /> : <Ionicons name="arrow-up" size={21} color="white" />}
          </Pressable>
        </View>
      </View>
      <Text style={s.footer}>As mensagens desta sessão não são guardadas pelo MEDLINK nesta interface. Evite partilhar dados pessoais identificáveis.</Text>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: theme.colors.background, paddingHorizontal: 16, paddingTop: 17 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 11, marginBottom: 13 },
  logo: { width: 48, height: 48, borderRadius: 16, backgroundColor: theme.colors.blue, alignItems: 'center', justifyContent: 'center' },
  headerText: { flex: 1 },
  eyebrow: { fontSize: 8, fontWeight: '900', letterSpacing: 1.1, color: theme.colors.blue },
  title: { fontSize: 20, fontWeight: '900', color: theme.colors.navy, marginTop: 2 },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 },
  dot: { width: 7, height: 7, borderRadius: 4 },
  online: { backgroundColor: theme.colors.success },
  offline: { backgroundColor: theme.colors.muted },
  status: { fontSize: 10, color: theme.colors.muted, fontWeight: '700' },
  notice: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, backgroundColor: '#FFF6DF', borderColor: '#F1E2B8', borderWidth: 1, borderRadius: 13, padding: 11, marginBottom: 10 },
  noticeText: { flex: 1, fontSize: 10, lineHeight: 15, color: '#74551B' },
  errorBox: { flexDirection: 'row', alignItems: 'flex-start', gap: 7, backgroundColor: '#FFF0F0', borderRadius: 12, padding: 10, marginBottom: 9 },
  errorText: { flex: 1, fontSize: 10, lineHeight: 15, color: theme.colors.danger },
  messages: { flex: 1 },
  messagesContent: { paddingVertical: 10, gap: 12 },
  messageRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 7, maxWidth: '94%' },
  userRow: { alignSelf: 'flex-end' },
  assistantRow: { alignSelf: 'flex-start' },
  smallLogo: { width: 25, height: 25, borderRadius: 9, backgroundColor: theme.colors.blueLight, alignItems: 'center', justifyContent: 'center' },
  bubble: { borderRadius: 16, paddingHorizontal: 13, paddingVertical: 11, maxWidth: '100%' },
  userBubble: { backgroundColor: theme.colors.blue, borderBottomRightRadius: 5 },
  assistantBubble: { backgroundColor: 'white', borderWidth: 1, borderColor: theme.colors.border, borderBottomLeftRadius: 5 },
  systemBubble: { backgroundColor: '#EEF3F8', borderWidth: 1, borderColor: '#E0E8F0' },
  messageText: { fontSize: 12, lineHeight: 18 },
  userText: { color: 'white' },
  assistantText: { color: theme.colors.text },
  controls: { gap: 8, paddingTop: 7 },
  callButton: { minHeight: 48, borderRadius: 15, backgroundColor: theme.colors.blue, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9, paddingHorizontal: 14 },
  callText: { color: 'white', fontSize: 12, fontWeight: '900' },
  callActions: { flexDirection: 'row', gap: 8 },
  micButton: { flex: 1, minHeight: 45, borderRadius: 14, backgroundColor: 'white', borderWidth: 1, borderColor: theme.colors.border, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7 },
  actionText: { color: theme.colors.blue, fontSize: 11, fontWeight: '800' },
  endButton: { minHeight: 45, borderRadius: 14, backgroundColor: theme.colors.danger, paddingHorizontal: 17, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7 },
  endText: { color: 'white', fontSize: 11, fontWeight: '900' },
  composer: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, backgroundColor: 'white', borderWidth: 1, borderColor: theme.colors.border, borderRadius: 17, padding: 7 },
  input: { flex: 1, minHeight: 42, maxHeight: 100, color: theme.colors.text, fontSize: 12, paddingHorizontal: 8, paddingVertical: 9 },
  sendButton: { width: 42, height: 42, borderRadius: 14, backgroundColor: theme.colors.blue, alignItems: 'center', justifyContent: 'center' },
  disabled: { opacity: 0.45 },
  footer: { textAlign: 'center', fontSize: 8, lineHeight: 12, color: theme.colors.muted, paddingVertical: 8 },
});