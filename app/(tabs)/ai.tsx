import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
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
import { theme } from '@/constants/theme';
import {
  checkMedlinkAI,
  isMedlinkAIConfigured,
  sendToMedlinkAI,
  type MedlinkAIHealth,
} from '@/lib/medlink-ai';

type ChatMessage = {
  id: string;
  role: 'user' | 'assistant' | 'system';
  text: string;
  researchOnly?: boolean;
};

function statusLabel(health: MedlinkAIHealth | null, checking: boolean) {
  if (checking) return 'A verificar motor…';
  if (!isMedlinkAIConfigured) return 'Servidor não configurado';
  if (!health) return 'Estado desconhecido';
  return health.model_loaded && health.status === 'ready' ? 'Motor experimental ligado' : 'Motor offline';
}

export default function MedlinkAIChat() {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'intro',
      role: 'system',
      text: 'Este é o espaço experimental do MEDLINK AI. As mensagens não são guardadas. Não introduza dados pessoais ou clínicos identificáveis.',
    },
  ]);
  const [health, setHealth] = useState<MedlinkAIHealth | null>(null);
  const [checking, setChecking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState('');
  const [connectionError, setConnectionError] = useState('');
  const scrollRef = useRef<ScrollViewInstance>(null);

  const refreshHealth = useCallback(async () => {
    if (!isMedlinkAIConfigured) {
      setHealth(null);
      setConnectionError('Falta configurar EXPO_PUBLIC_MEDLINK_AI_URL no ambiente de compilação do APK.');
      return;
    }
    setChecking(true);
    setConnectionError('');
    try {
      const result = await checkMedlinkAI();
      setHealth(result);
      if (!result.model_loaded || result.status !== 'ready') {
        setConnectionError('O servidor foi encontrado, mas não tem um checkpoint MEDLINK Brain válido carregado.');
      }
    } catch (error) {
      setHealth(null);
      setConnectionError(error instanceof Error ? error.message : 'Não foi possível contactar o servidor.');
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    refreshHealth();
  }, [refreshHealth]);

  const addMessage = (message: ChatMessage) => {
    setMessages(current => [...current, message]);
    requestAnimationFrame(() => scrollRef.current?.scrollToEnd({ animated: true }));
  };

  async function sendMessage() {
    const text = draft.trim();
    if (!text || busy) return;
    if (text.length > 1000) {
      setConnectionError('A mensagem ultrapassa o limite experimental de 1.000 caracteres.');
      return;
    }
    setDraft('');
    addMessage({ id: `user-${Date.now()}`, role: 'user', text });
    setBusy(true);
    setConnectionError('');
    try {
      const result = await sendToMedlinkAI(text);
      if (result.clinical_validation !== false || result.research_only !== true) {
        throw new Error('Resposta rejeitada: o servidor não declarou o modo de investigação esperado.');
      }
      const reply = result.text?.trim();
      if (!reply) throw new Error('O motor não gerou texto nesta tentativa.');
      addMessage({
        id: `assistant-${Date.now()}`,
        role: 'assistant',
        text: reply,
        researchOnly: true,
      });
    } catch (error) {
      const reason = error instanceof Error ? error.message : 'Falha desconhecida.';
      setConnectionError(reason);
      addMessage({
        id: `system-${Date.now()}`,
        role: 'system',
        text: 'Não foi gerada uma resposta de IA. Verifique a ligação e o estado do checkpoint antes de tentar novamente.',
      });
    } finally {
      setBusy(false);
      refreshHealth();
    }
  }

  const isReady = health?.status === 'ready' && health.model_loaded === true;

  return (
    <KeyboardAvoidingView
      style={s.page}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 80 : 0}
    >
      <View style={s.header}>
        <View style={s.brandMark}><Ionicons name="sparkles" size={22} color="white" /></View>
        <View style={s.headerText}>
          <Text style={s.eyebrow}>LABORATÓRIO EXPERIMENTAL</Text>
          <Text style={s.title}>MEDLINK AI</Text>
          <View style={s.statusRow}>
            <View style={[s.dot, isReady ? s.dotReady : s.dotOffline]} />
            <Text style={s.status}>{statusLabel(health, checking)}</Text>
          </View>
        </View>
        <Pressable onPress={refreshHealth} style={s.refresh} accessibilityRole="button" accessibilityLabel="Verificar ligação">
          {checking ? <ActivityIndicator color={theme.colors.blue} /> : <Ionicons name="refresh" size={19} color={theme.colors.blue} />}
        </Pressable>
      </View>

      <View style={s.warning}>
        <Ionicons name="shield-checkmark-outline" size={18} color="#93610A" />
        <Text style={s.warningText}>
          Protótipo de investigação, sem validação clínica. Não fornece diagnóstico, prescrição ou aconselhamento médico. Em emergências, procure assistência presencial.
        </Text>
      </View>

      {!!connectionError && (
        <View style={s.errorBox}>
          <Ionicons name="alert-circle-outline" size={17} color={theme.colors.danger} />
          <Text style={s.errorText}>{connectionError}</Text>
        </View>
      )}

      <ScrollView
        ref={scrollRef}
        style={s.messages}
        contentContainerStyle={s.messagesContent}
        keyboardShouldPersistTaps="handled"
        onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: true })}
      >
        {messages.map(message => (
          <View
            key={message.id}
            style={[
              s.messageRow,
              message.role === 'user' ? s.userRow : s.assistantRow,
            ]}
          >
            {message.role !== 'user' && (
              <View style={s.smallMark}><Ionicons name="sparkles" size={13} color={theme.colors.blue} /></View>
            )}
            <View style={[
              s.bubble,
              message.role === 'user' ? s.userBubble : message.role === 'system' ? s.systemBubble : s.assistantBubble,
            ]}>
              <Text style={[
                s.messageText,
                message.role === 'user' ? s.userMessageText : s.assistantMessageText,
              ]}>{message.text}</Text>
              {message.researchOnly && <Text style={s.messageMeta}>Texto experimental · não validado</Text>}
            </View>
          </View>
        ))}
        {busy && (
          <View style={s.typing}>
            <ActivityIndicator size="small" color={theme.colors.blue} />
            <Text style={s.typingText}>A testar o MEDLINK Brain…</Text>
          </View>
        )}
      </ScrollView>

      <View style={s.composer}>
        <TextInput
          value={draft}
          onChangeText={setDraft}
          style={s.input}
          placeholder="Escreva uma mensagem de teste…"
          placeholderTextColor="#8B9BAE"
          multiline
          maxLength={1000}
          editable={!busy}
          returnKeyType="default"
          accessibilityLabel="Mensagem para o MEDLINK AI"
        />
        <Pressable
          onPress={sendMessage}
          disabled={!draft.trim() || busy}
          style={[s.sendButton, (!draft.trim() || busy) && s.sendDisabled]}
          accessibilityRole="button"
          accessibilityLabel="Enviar mensagem de teste"
        >
          {busy ? <ActivityIndicator color="white" size="small" /> : <Ionicons name="arrow-up" size={21} color="white" />}
        </Pressable>
      </View>
      <Text style={s.footer}>Não introduza nomes, contactos, exames, diagnósticos ou outros dados de saúde identificáveis.</Text>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: theme.colors.background, paddingHorizontal: 16, paddingTop: 17 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 11, marginBottom: 13 },
  brandMark: { width: 47, height: 47, borderRadius: 16, backgroundColor: theme.colors.navy, alignItems: 'center', justifyContent: 'center' },
  headerText: { flex: 1 },
  eyebrow: { fontSize: 8, fontWeight: '900', letterSpacing: 1.2, color: theme.colors.blue },
  title: { fontSize: 20, fontWeight: '900', color: theme.colors.navy, marginTop: 2 },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 },
  dot: { width: 7, height: 7, borderRadius: 4 },
  dotReady: { backgroundColor: theme.colors.success },
  dotOffline: { backgroundColor: theme.colors.danger },
  status: { fontSize: 10, color: theme.colors.muted, fontWeight: '700' },
  refresh: { width: 42, height: 42, borderRadius: 14, backgroundColor: 'white', borderWidth: 1, borderColor: theme.colors.border, alignItems: 'center', justifyContent: 'center' },
  warning: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, backgroundColor: '#FFF6DF', borderColor: '#F1E2B8', borderWidth: 1, borderRadius: 13, padding: 11, marginBottom: 10 },
  warningText: { flex: 1, fontSize: 10, lineHeight: 15, color: '#74551B' },
  errorBox: { flexDirection: 'row', alignItems: 'flex-start', gap: 7, backgroundColor: '#FFF0F0', borderRadius: 12, padding: 10, marginBottom: 9 },
  errorText: { flex: 1, fontSize: 10, lineHeight: 15, color: theme.colors.danger },
  messages: { flex: 1 },
  messagesContent: { paddingVertical: 10, gap: 12 },
  messageRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 7, maxWidth: '94%' },
  userRow: { alignSelf: 'flex-end' },
  assistantRow: { alignSelf: 'flex-start' },
  smallMark: { width: 25, height: 25, borderRadius: 9, backgroundColor: theme.colors.blueLight, alignItems: 'center', justifyContent: 'center' },
  bubble: { borderRadius: 16, paddingHorizontal: 13, paddingVertical: 11, maxWidth: '100%' },
  userBubble: { backgroundColor: theme.colors.blue, borderBottomRightRadius: 5 },
  assistantBubble: { backgroundColor: 'white', borderWidth: 1, borderColor: theme.colors.border, borderBottomLeftRadius: 5 },
  systemBubble: { backgroundColor: '#EEF3F8', borderWidth: 1, borderColor: '#E0E8F0' },
  messageText: { fontSize: 12, lineHeight: 18 },
  userMessageText: { color: 'white' },
  assistantMessageText: { color: theme.colors.text },
  messageMeta: { fontSize: 8, color: theme.colors.muted, marginTop: 7, fontWeight: '700' },
  typing: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10 },
  typingText: { fontSize: 10, color: theme.colors.muted },
  composer: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, backgroundColor: 'white', borderWidth: 1, borderColor: theme.colors.border, borderRadius: 17, padding: 7, marginTop: 7 },
  input: { flex: 1, minHeight: 42, maxHeight: 100, color: theme.colors.text, fontSize: 12, paddingHorizontal: 8, paddingVertical: 9 },
  sendButton: { width: 42, height: 42, borderRadius: 14, backgroundColor: theme.colors.blue, alignItems: 'center', justifyContent: 'center' },
  sendDisabled: { opacity: 0.45 },
  footer: { textAlign: 'center', fontSize: 8, lineHeight: 12, color: theme.colors.muted, paddingVertical: 8 },
});
