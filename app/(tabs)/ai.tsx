import { useEffect, useRef, useState } from 'react';
import { router } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  ActivityIndicator,
  Animated,
  Easing,
  Alert,
  Image,
  Linking,
  Modal,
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
import * as ImagePicker from 'expo-image-picker';
import { AudioSession, VideoTrack } from '@livekit/react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ParticipantKind, Room, RoomEvent, Track } from 'livekit-client';
import { supabase } from '@/lib/supabase';
import { theme } from '@/constants/theme';
import { ensurePermission } from '@/lib/permissions';

type ChatMessage = {
  id: string;
  role: 'user' | 'assistant' | 'system';
  text: string;
};

type AvatarVideoTrackRef = {
  participant: any;
  publication: any;
  source: any;
} | null;

export default function MedlinkBrainScreen() {
  const insets = useSafeAreaInsets();
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'system',
      text: 'Olá. Sou o MEDLINK Brain. Posso ajudar com informação geral de saúde e orientar sobre os serviços disponíveis. Não substituo uma consulta médica.',
    },
  ]);
  const [connected, setConnected] = useState(false);
  const [agentConnected, setAgentConnected] = useState(false);
  const [agentSpeaking, setAgentSpeaking] = useState(false);
  const [avatarVideoTrackRef, setAvatarVideoTrackRef] = useState<AvatarVideoTrackRef>(null);
  const avatarPulse = useRef(new Animated.Value(1)).current;
  const avatarDrift = useRef(new Animated.Value(0)).current;
  const avatarJump = useRef(new Animated.Value(0)).current;
  const avatarTurn = useRef(new Animated.Value(0)).current;
  const lastAssistantMessageId = useRef('welcome');
  const [connecting, setConnecting] = useState(false);
  const [microphoneEnabled, setMicrophoneEnabled] = useState(false);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const [awaitingResponse, setAwaitingResponse] = useState(false);
  const responseTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [donationPromptVisible, setDonationPromptVisible] = useState(true);
  const [cameraConsent, setCameraConsent] = useState(false);
  const [permissionSettings, setPermissionSettings] = useState(false);
  const [capturedImage, setCapturedImage] = useState<string | null>(null);
  const roomRef = useRef<Room | null>(null);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const audioActiveRef = useRef(false);
  const voiceAllowedRef = useRef(false);

  function setAgentAudioSubscription(room: Room, enabled: boolean) {
    for (const participant of room.remoteParticipants.values()) {
      for (const publication of participant.audioTrackPublications.values()) {
        void publication.setSubscribed(enabled);
      }
    }
  }

  const appendMessage = (message: ChatMessage) => {
    setMessages(current => [...current.slice(-79), message]);
    requestAnimationFrame(() => scrollRef.current?.scrollToEnd({ animated: true }));
  };

  function getVoiceAgent(room: Room) {
    return Array.from(room.remoteParticipants.values()).find(participant =>
      participant.kind === ParticipantKind.AGENT &&
      !participant.attributes['lk.publish_on_behalf']
    ) ?? null;
  }

  function getAvatarWorker(room: Room) {
    const voiceAgent = getVoiceAgent(room);
    if (!voiceAgent) return null;
    return Array.from(room.remoteParticipants.values()).find(participant =>
      participant.kind === ParticipantKind.AGENT &&
      participant.attributes['lk.publish_on_behalf'] === voiceAgent.identity
    ) ?? null;
  }

  function syncAvatarVideoTrack(room: Room) {
    const avatarWorker = getAvatarWorker(room);
    let selectedTrack: AvatarVideoTrackRef = null;

    for (const participant of room.remoteParticipants.values()) {
      for (const publication of participant.videoTrackPublications.values()) {
        const isAvatarVideo = !!avatarWorker && participant.identity === avatarWorker.identity;
        void publication.setSubscribed(isAvatarVideo);
        if (isAvatarVideo && publication.track) {
          selectedTrack = { participant, publication, source: publication.source };
        }
      }
    }

    setAvatarVideoTrackRef(selectedTrack);
    setAgentConnected(!!getVoiceAgent(room));
  }

  async function waitForAgent(room: Room) {
    if (getVoiceAgent(room)) {
      setAgentConnected(true);
      return;
    }
    await new Promise<void>((resolve, reject) => {
      const cleanup = () => {
        clearTimeout(timeout);
        room.off(RoomEvent.ParticipantConnected, onParticipant);
      };
      const onParticipant = () => {
        if (!getVoiceAgent(room)) return;
        cleanup();
        syncAvatarVideoTrack(room);
        resolve();
      };
      const timeout = setTimeout(() => {
        cleanup();
        reject(new Error('A sala foi ligada, mas o MEDLINK Brain não entrou. Tente novamente dentro de instantes.'));
      }, 15000);
      room.on(RoomEvent.ParticipantConnected, onParticipant);
    });
  }

  async function requestMicrophonePermission() {
    const result = await ensurePermission('microfone');
    setPermissionSettings(result === 'bloqueada');
    console.info('[MEDLINK Brain] permissão do microfone', { result });
    return result === 'concedida';
  }

  async function ensureSession(withVoice: boolean) {
    if (roomRef.current) {
      if (withVoice && !microphoneEnabled) {
        await waitForAgent(roomRef.current);
        voiceAllowedRef.current = true;
        const permissionGranted = await requestMicrophonePermission();
        if (!permissionGranted) throw new Error('Permita o acesso ao microfone para conversar por voz. Também pode continuar por texto.');
        if (!audioActiveRef.current) {
          await AudioSession.startAudioSession();
          audioActiveRef.current = true;
        }
        await roomRef.current.localParticipant.setMicrophoneEnabled(true);
        setAgentAudioSubscription(roomRef.current, true);
        setMicrophoneEnabled(true);
      }
      return roomRef.current;
    }
    if (connecting) throw new Error('A ligação está a iniciar. Aguarde um momento.');
    if (!supabase) throw new Error('A ligação segura ao MEDLINK não está configurada.');

    setConnecting(true);
    setError('');
    let room: Room | null = null;
    let audioStarted = false;
    try {
      if (withVoice) {
        const permissionGranted = await requestMicrophonePermission();
        if (!permissionGranted) throw new Error('Permita o acesso ao microfone ou envie a sua pergunta por texto.');
        await AudioSession.startAudioSession();
        audioStarted = true;
      }

      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      if (sessionError || !sessionData.session) {
        throw new Error('Inicie sessão no MEDLINK antes de conversar com o MEDLINK Brain.');
      }

      const preferredLanguage = await AsyncStorage.getItem('medlink-language') || 'pt-AO';
      const { data, error: tokenError } = await supabase.functions.invoke('medlink-livekit-token', { body: { language: preferredLanguage } });
      if (tokenError) {
        let detail = tokenError.message || 'Não foi possível obter uma sessão segura.';
        const context = (tokenError as any).context;
        if (context && typeof context.json === 'function') {
          try {
            const body = await context.json();
            if (body?.error) detail = body.error;
          } catch {
            // Keep the safe fallback message.
          }
        }
        throw new Error(detail);
      }
      if (!data?.server_url || !data?.participant_token) {
        throw new Error(data?.error || 'O servidor de conversa ainda não está configurado.');
      }

      room = new Room();
      const activeRoom = room;
      const receiveTextStream = async (reader: { readAll: () => Promise<string> }, participantInfo: { identity: string }) => {
        try {
          const content = (await reader.readAll()).trim();
          if (!content) return;
          if (responseTimeoutRef.current) clearTimeout(responseTimeoutRef.current);
          responseTimeoutRef.current = null;
          setAwaitingResponse(false);
          setError('');
          console.info('[MEDLINK Brain] resposta recebida', { topic: 'lk.chat', chars: content.length });
          const isLocalUser = participantInfo.identity === room?.localParticipant.identity;
          if (isLocalUser) return;
          appendMessage({
            id: 'stream-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7),
            role: 'assistant',
            text: content,
          });
        } catch (streamError) {
          console.error('[MEDLINK Brain] falha ao ler stream de texto', streamError);
        }
      };

      // Agent Builder publica respostas de texto no tópico lk.chat.
      // Transcrições de voz continuam a chegar em lk.transcription.
      room.registerTextStreamHandler('lk.chat', receiveTextStream);
      room.registerTextStreamHandler('lk.transcription', receiveTextStream);

      voiceAllowedRef.current = withVoice;
      room.on(RoomEvent.TrackPublished, (publication, participant) => {
        if (publication.kind === Track.Kind.Audio) {
          void publication.setSubscribed(voiceAllowedRef.current);
        }
        if (publication.kind === Track.Kind.Video) {
          const voiceAgent = getVoiceAgent(activeRoom);
          const isAvatarWorker = !!voiceAgent &&
            participant.kind === ParticipantKind.AGENT &&
            participant.attributes['lk.publish_on_behalf'] === voiceAgent.identity;
          void publication.setSubscribed(isAvatarWorker);
          syncAvatarVideoTrack(activeRoom);
        }
      });
      room.on(RoomEvent.TrackSubscribed, (track, publication, participant) => {
        const voiceAgent = getVoiceAgent(activeRoom);
        const isAvatarWorker = !!voiceAgent &&
          participant.kind === ParticipantKind.AGENT &&
          participant.attributes['lk.publish_on_behalf'] === voiceAgent.identity;
        if (track.kind === Track.Kind.Video && isAvatarWorker) {
          setAvatarVideoTrackRef({ participant, publication, source: publication.source });
        }
      });
      room.on(RoomEvent.TrackUnsubscribed, (track, publication, participant) => {
        const voiceAgent = getVoiceAgent(activeRoom);
        const isAvatarWorker = !!voiceAgent &&
          participant.kind === ParticipantKind.AGENT &&
          participant.attributes['lk.publish_on_behalf'] === voiceAgent.identity;
        if (track.kind === Track.Kind.Video && isAvatarWorker) {
          setAvatarVideoTrackRef(current =>
            current?.publication?.trackSid === publication.trackSid ? null : current
          );
        }
      });

      room.on(RoomEvent.ActiveSpeakersChanged, speakers => {
        const voiceAgent = getVoiceAgent(activeRoom);
        setAgentSpeaking(!!voiceAgent && speakers.some(participant =>
          participant.identity === voiceAgent.identity ||
          participant.attributes['lk.publish_on_behalf'] === voiceAgent.identity
        ));
      });
      room.on(RoomEvent.ParticipantConnected, () => syncAvatarVideoTrack(activeRoom));
      room.on(RoomEvent.ParticipantDisconnected, () => syncAvatarVideoTrack(activeRoom));

      room.on(RoomEvent.Disconnected, () => {
        voiceAllowedRef.current = false;
        setConnected(false);
        setAgentConnected(false);
        setAgentSpeaking(false);
        setAvatarVideoTrackRef(null);
        setMicrophoneEnabled(false);
        roomRef.current = null;
        if (audioActiveRef.current) {
          audioActiveRef.current = false;
          void AudioSession.stopAudioSession();
        }
      });

      console.info('[MEDLINK Brain] a ligar à sala LiveKit', { server_url: data.server_url, language: preferredLanguage });
      await room.connect(data.server_url, data.participant_token);
      console.info('[MEDLINK Brain] sala ligada', { remoteParticipants: room.remoteParticipants.size });
      setAgentAudioSubscription(room, withVoice);
      syncAvatarVideoTrack(room);
      if (withVoice) {
        await waitForAgent(room);
        await room.localParticipant.setMicrophoneEnabled(true);
      }
      roomRef.current = room;
      audioActiveRef.current = audioStarted;
      setConnected(true);
      setAgentConnected(!!getVoiceAgent(room));
      setMicrophoneEnabled(withVoice);
      appendMessage({
        id: 'connected-' + Date.now(),
        role: 'system',
        text: withVoice
          ? 'Ligação de voz estabelecida. Também pode escrever a sua pergunta.'
          : 'Conversa segura iniciada. Pode escrever; toque no telefone para activar a voz.',
      });
      return room;
    } catch (cause) {
      if (room) await room.disconnect().catch(() => undefined);
      if (audioStarted) await AudioSession.stopAudioSession().catch(() => undefined);
      audioActiveRef.current = false;
      const reason = cause instanceof Error ? cause.message : 'Não foi possível iniciar a conversa.';
      console.error('[MEDLINK Brain] falha ao iniciar sessão', cause);
      setError(reason);
      throw cause;
    } finally {
      setConnecting(false);
    }
  }

  async function endSession() {
    const room = roomRef.current;
    roomRef.current = null;
    setConnected(false);
    setAgentConnected(false);
    setAvatarVideoTrackRef(null);
    setMicrophoneEnabled(false);
    voiceAllowedRef.current = false;
    if (room) {
      await room.localParticipant.setMicrophoneEnabled(false).catch(() => undefined);
      setAgentAudioSubscription(room, false);
      await room.disconnect().catch(() => undefined);
    }
    if (audioActiveRef.current) {
      audioActiveRef.current = false;
      await AudioSession.stopAudioSession().catch(() => undefined);
    }
  }

  async function toggleCall() {
    if (connecting) return;
    if (connected && microphoneEnabled) {
      const room = roomRef.current;
      if (!room) return;
      voiceAllowedRef.current = false;
      await room.localParticipant.setMicrophoneEnabled(false).catch(() => undefined);
      setAgentAudioSubscription(room, false);
      setMicrophoneEnabled(false);
      if (audioActiveRef.current) {
        audioActiveRef.current = false;
        await AudioSession.stopAudioSession().catch(() => undefined);
      }
      return;
    }
    try {
      await ensureSession(true);
    } catch {
      // The error is displayed in the screen.
    }
  }

  async function captureHealthImage() {
    if (!cameraConsent) {
      Alert.alert(
        'Consentimento para usar a câmara',
        'A câmara só será aberta depois da sua autorização. A fotografia ficará apenas nesta pré-visualização até decidir o que fazer. Não será enviada automaticamente.',
        [
          { text: 'Cancelar', style: 'cancel' },
          { text: 'Autorizar câmara', onPress: () => { setCameraConsent(true); void openCamera(); } },
        ],
      );
      return;
    }
    await openCamera();
  }

  async function openCamera() {
    try {
      const permission = await ensurePermission('camara');
      setPermissionSettings(permission === 'bloqueada');
      if (permission !== 'concedida') {
        setError(permission === 'bloqueada'
          ? 'A permissão da câmara está bloqueada. Abra as definições da aplicação e autorize a câmara.'
          : 'Sem permissão da câmara. Toque em tentar novamente para voltar a pedir autorização.');
        return;
      }
      const result = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], allowsEditing: true, quality: 0.75 });
      if (!result.canceled && result.assets?.[0]?.uri) setCapturedImage(result.assets[0].uri);
    } catch {
      setError('Não foi possível abrir a câmara. Verifique a permissão e tente novamente.');
    }
  }

  async function sendMessage() {
    const text = draft.trim();
    if (!text || sending || connecting) return;
    if (text.length > 1000) {
      setError('A mensagem ultrapassa o limite de 1.000 caracteres.');
      return;
    }

    setSending(true);
    setError('');
    try {
      const room = await ensureSession(false);
      await waitForAgent(room);
      console.info('[MEDLINK Brain] envio de mensagem', { topic: 'lk.chat', chars: text.length });
      await room.localParticipant.sendText(text, { topic: 'lk.chat' });
      setDraft('');
      appendMessage({ id: 'user-' + Date.now(), role: 'user', text });
      setAwaitingResponse(true);
      if (responseTimeoutRef.current) clearTimeout(responseTimeoutRef.current);
      responseTimeoutRef.current = setTimeout(() => {
        setAwaitingResponse(false);
        setDraft(text);
        setError('Sem resposta da IA. Verifique a ligação e tente novamente.');
        console.error('[MEDLINK Brain] timeout sem resposta', { topic: 'lk.chat' });
        responseTimeoutRef.current = null;
      }, 25000);
    } catch (cause) {
      const reason = cause instanceof Error ? cause.message : 'Não foi possível enviar a mensagem ao MEDLINK Brain.';
      console.error('[MEDLINK Brain] falha no envio', cause);
      setAwaitingResponse(false);
      setError(reason);
      setDraft(text);
    } finally {
      setSending(false);
    }
  }

  useEffect(() => {
    return () => {
      const room = roomRef.current;
      avatarPulse.stopAnimation();
      roomRef.current = null;
      setAgentConnected(false);
      voiceAllowedRef.current = false;
      if (room) void room.disconnect();
      if (responseTimeoutRef.current) clearTimeout(responseTimeoutRef.current);
      if (audioActiveRef.current) void AudioSession.stopAudioSession();
    };
  }, [avatarPulse]);

  useEffect(() => {
    avatarDrift.setValue(0);
    const movement = Animated.loop(Animated.sequence([
      Animated.timing(avatarDrift, { toValue: 1, duration: 2400, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      Animated.timing(avatarDrift, { toValue: -1, duration: 2800, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      Animated.timing(avatarDrift, { toValue: 0, duration: 1800, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
    ]));
    movement.start();
    return () => movement.stop();
  }, [avatarDrift]);

  useEffect(() => {
    const jumps = Animated.loop(Animated.sequence([
      Animated.delay(4200),
      Animated.timing(avatarJump, { toValue: 1, duration: 260, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      Animated.timing(avatarJump, { toValue: 0, duration: 420, easing: Easing.bounce, useNativeDriver: true }),
      Animated.delay(5200),
    ]));
    jumps.start();
    return () => jumps.stop();
  }, [avatarJump]);

  useEffect(() => {
    const latestAssistant = [...messages].reverse().find(message => message.role === 'assistant');
    if (!latestAssistant || latestAssistant.id === lastAssistantMessageId.current) return;
    lastAssistantMessageId.current = latestAssistant.id;
    avatarTurn.stopAnimation();
    avatarTurn.setValue(0);
    Animated.sequence([
      Animated.timing(avatarTurn, { toValue: 1, duration: 1050, easing: Easing.inOut(Easing.cubic), useNativeDriver: true }),
      Animated.timing(avatarTurn, { toValue: 0, duration: 180, easing: Easing.out(Easing.quad), useNativeDriver: true }),
    ]).start();
  }, [messages, avatarTurn]);

  useEffect(() => {
    avatarPulse.stopAnimation();
    if (!agentSpeaking) {
      Animated.timing(avatarPulse, { toValue: 1, duration: 220, useNativeDriver: true }).start();
      return;
    }
    const pulse = Animated.loop(Animated.sequence([
      Animated.timing(avatarPulse, { toValue: 1.055, duration: 420, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      Animated.timing(avatarPulse, { toValue: 1, duration: 420, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
    ]));
    pulse.start();
    return () => pulse.stop();
  }, [agentSpeaking, avatarPulse]);

  return (
    <KeyboardAvoidingView
      style={s.page}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 80 : 0}
    >
      <View style={s.avatarStage}>
        <Animated.View style={[s.fullAvatarMotion, {
          transform: [
            { translateX: avatarDrift.interpolate({ inputRange: [-1, 1], outputRange: [-13, 13] }) },
            { translateY: Animated.add(avatarDrift.interpolate({ inputRange: [-1, 1], outputRange: [5, -9] }), avatarJump.interpolate({ inputRange: [0, 1], outputRange: [0, -42] })) },
            { rotate: avatarDrift.interpolate({ inputRange: [-1, 0, 1], outputRange: ['-1.8deg', '0deg', '1.8deg'] }) },
            { rotateY: avatarTurn.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) },
            { scale: avatarPulse },
          ],
        }]}>
          {avatarVideoTrackRef ? (
            <VideoTrack trackRef={avatarVideoTrackRef} style={s.fullAvatar} />
          ) : (
            <Image
              source={{ uri: 'https://eurzkmedgpulncxemqil.supabase.co/storage/v1/object/public/medlink-assistant/file_0000000033c88246ab465b5a7b8aafed.png' }}
              style={s.fullAvatar}
              resizeMode="contain"
              accessibilityLabel="Retrato da assistente virtual MEDLINK"
            />
          )}
        </Animated.View>

        <View style={[s.headerOverlay, { top: Math.max(insets.top, 8) + 8 }]}>
          <View style={s.headerText}>
            <Text style={s.eyebrow}>ASSISTENTE DIGITAL DE SAÚDE</Text>
            <Text style={s.title}>MEDLINK Brain</Text>
            <View style={s.statusRow}>
              <View style={[s.dot, connected ? s.online : s.offline]} />
              <Text style={s.status}>
                {connecting ? 'A ligar ao MEDLINK Brain…' : connected ? (agentSpeaking ? 'Assistente está a falar…' : agentConnected ? (microphoneEnabled ? 'Brain ligado · voz e texto' : 'Brain ligado · texto') : 'Sala ligada · a aguardar Brain') : 'Pronta para conversar'}
              </Text>
            </View>
          </View>
          <Pressable onPress={() => void captureHealthImage()} style={s.headerAction} accessibilityRole="button" accessibilityLabel="Abrir câmara">
            <Ionicons name="camera-outline" size={22} color={theme.colors.blue} />
          </Pressable>
          <Pressable onPress={() => router.push('/(auth)/language')} style={s.headerAction} accessibilityRole="button" accessibilityLabel="Escolher idioma da IA">
            <Ionicons name="language-outline" size={22} color={theme.colors.blue} />
          </Pressable>
        </View>

        {!!error && (
          <View style={[s.errorBox, s.overlayError]}>
            <Ionicons name="alert-circle-outline" size={18} color={theme.colors.danger} />
            <View style={{ flex: 1 }}>
              <Text style={s.errorText}>{error}</Text>
              {(error.includes('Sem resposta da IA') || error.includes('não devolveu uma resposta')) && (
                <Pressable onPress={() => { setError(''); void sendMessage(); }} style={{ paddingTop: 7 }}>
                  <Text style={{ fontSize: 11, fontWeight: '900', color: theme.colors.blue }}>Repetir envio</Text>
                </Pressable>
              )}
              {permissionSettings && (
                <Pressable onPress={() => void Linking.openSettings()} style={{ paddingTop: 7 }}>
                  <Text style={{ fontSize: 11, fontWeight: '900', color: theme.colors.blue }}>Abrir permissões da aplicação</Text>
                </Pressable>
              )}
            </View>
          </View>
        )}

        {capturedImage && (
          <View style={s.previewOverlay}>
            <Image source={{ uri: capturedImage }} style={s.previewImageSmall} resizeMode="cover" />
            <Pressable onPress={() => setCapturedImage(null)} style={s.previewRemove}>
              <Ionicons name="close-circle" size={21} color={theme.colors.danger} />
            </Pressable>
          </View>
        )}

        <View style={s.avatarStatusPill}>
          <View style={[s.dot, connected ? s.online : s.offline]} />
          <Text style={s.avatarStatusText}>{agentSpeaking ? 'A falar' : connected ? 'Disponível para conversar' : 'Pronta para conversar'}</Text>
        </View>

        <View style={s.subtitlePanel}>
          <Text style={s.subtitleName}>MEDLINK · ASSISTENTE VIRTUAL</Text>
          <Text style={s.subtitleText} numberOfLines={5}>
            {([...messages].reverse().find(message => message.role === 'assistant')?.text) || 'Olá! Sou a assistente virtual da MEDLINK. Estou aqui para ajudar.'}
          </Text>
        </View>
      </View>

      <View style={s.controls}>
        <View style={s.composer}>
          <TextInput
            value={draft}
            onChangeText={setDraft}
            style={s.input}
            placeholder="Escreva a sua pergunta ao MEDLINK Brain…"
            placeholderTextColor="#8B9BAE"
            multiline
            maxLength={1000}
            editable={!sending && !connecting}
            returnKeyType="send"
            accessibilityLabel="Mensagem para o MEDLINK Brain"
          />
          <Pressable
            onPress={toggleCall}
            disabled={connecting}
            style={[s.callIconButton, microphoneEnabled && s.callActive, connecting && s.disabled]}
            accessibilityRole="button"
            accessibilityLabel={microphoneEnabled ? 'Desactivar chamada de voz' : 'Iniciar chamada de voz'}
          >
            {connecting ? <ActivityIndicator color={theme.colors.blue} size="small" /> : <Ionicons name={microphoneEnabled ? 'call' : 'call-outline'} size={24} color={microphoneEnabled ? 'white' : theme.colors.blue} />}
          </Pressable>
          <Pressable
            onPress={sendMessage}
            disabled={!draft.trim() || sending || connecting}
            style={[s.sendButton, (!draft.trim() || sending || connecting) && s.disabled]}
            accessibilityRole="button"
            accessibilityLabel="Enviar mensagem"
          >
            {sending ? <ActivityIndicator color="white" size="small" /> : <Ionicons name="arrow-up" size={26} color="white" />}
          </Pressable>
        </View>
        <Text style={s.hint}>
          {awaitingResponse ? 'MEDLINK Brain está a escrever…' : connected && !agentConnected ? 'A aguardar que o assistente entre na sala segura…' : connected ? 'MEDLINK Brain disponível. Pode enviar texto ou activar a voz.' : 'Pode escrever e enviar sem iniciar uma chamada.'}
        </Text>
      </View>
      <Text style={[s.footer, { paddingBottom: Math.max(insets.bottom, 7) }]}>
        Informação geral de saúde. Em emergência, procure assistência presencial.
      </Text>
      <Modal visible={donationPromptVisible} transparent animationType="fade" onRequestClose={() => setDonationPromptVisible(false)}>
        <View style={s.donationBackdrop}>
          <View style={s.donationCard}>
            <View style={s.donationIcon}><Ionicons name="heart" size={25} color={theme.colors.blue} /></View>
            <Text style={s.donationEyebrow}>APOIE O MEDLINK ANGOLA</Text>
            <Text style={s.donationTitle}>Ajude-nos a manter este serviço disponível</Text>
            <Text style={s.donationText}>Antes de começar a conversa, a MEDLINK pede uma contribuição voluntária de:</Text>
            <View style={s.donationAmount}><Text style={s.donationAmountText}>3.000 Kz</Text></View>
            <Text style={s.donationMethod}>Express Money ou Unitel Money</Text>
            <Text selectable style={s.donationPhone}>+244 976 848 444</Text>
            <Text style={s.donationNote}>A doação é opcional. Não precisa de pagar para utilizar a IA. Se estiver perante uma emergência, continue imediatamente e procure assistência presencial.</Text>
            <Pressable onPress={() => setDonationPromptVisible(false)} style={s.donationContinue} accessibilityRole="button" accessibilityLabel="Continuar sem doar">
              <Text style={s.donationContinueText}>Continuar sem doar</Text>
            </Pressable>
            <Text style={s.donationThanks}>Obrigado por apoiar a saúde em Angola.</Text>
          </View>
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#F6F9FC', paddingHorizontal: 0, paddingTop: 0 },
  headerOverlay: { position: 'absolute', left: 12, right: 12, zIndex: 10, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: 'rgba(255,255,255,0.94)', borderRadius: 18, padding: 10, borderWidth: 1, borderColor: '#DCE8F3' },
  headerAction: { width: 42, height: 42, borderRadius: 13, backgroundColor: '#EAF3FB', alignItems: 'center', justifyContent: 'center' },
  overlayError: { position: 'absolute', top: 82, left: 12, right: 12, zIndex: 9 },
  previewOverlay: { position: 'absolute', top: 86, right: 12, width: 82, height: 92, zIndex: 8, backgroundColor: 'white', borderRadius: 12, padding: 4, elevation: 4 },
  previewImageSmall: { width: '100%', height: '100%', borderRadius: 9 },
  previewRemove: { position: 'absolute', top: -7, right: -7, backgroundColor: 'white', borderRadius: 12 },
  heroAvatarFrame: { width: 62, height: 62, borderRadius: 21, overflow: 'visible', borderWidth: 2, borderColor: '#D5E9F8', backgroundColor: '#EAF3FB' },
  heroAvatarSpeaking: { borderColor: '#159B65' },
  heroAvatar: { width: '100%', height: '100%', borderRadius: 19 },
  avatarOnlineDot: { position: 'absolute', right: -2, bottom: -2, width: 14, height: 14, borderRadius: 7, backgroundColor: '#159B65', borderWidth: 2, borderColor: '#F6F9FC' },
  assistantIdentity: { fontSize: 9, color: '#71869A', marginTop: 2, fontWeight: '700' },
  headerText: { flex: 1 },
  languageButton: { width: 48, height: 48, borderRadius: 15, backgroundColor: '#EAF3FB', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#D7E6F3' },
  eyebrow: { fontSize: 9, fontWeight: '800', letterSpacing: 0.8, color: theme.colors.blue },
  title: { fontSize: 21, fontWeight: '800', color: theme.colors.navy, marginTop: 2 },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 5 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  online: { backgroundColor: '#159B65' },
  offline: { backgroundColor: '#8A9AAE' },
  status: { fontSize: 11, color: '#687B91', fontWeight: '700' },
  cameraAction: { flexDirection:'row', alignItems:'center', gap:11, backgroundColor:'white', borderWidth:1, borderColor:'#DCE8F3', borderRadius:14, padding:12, marginBottom:10 },
  cameraTitle: { fontSize:13, fontWeight:'900', color:theme.colors.navy },
  cameraSub: { fontSize:10, lineHeight:15, color:'#687B91', marginTop:3 },
  previewCard: { backgroundColor:'white', borderWidth:1, borderColor:'#DCE8F3', borderRadius:14, padding:10, marginBottom:10 },
  previewImage: { width:'100%', height:180, borderRadius:10, backgroundColor:'#EEF3F8' },
  previewTitle: { fontSize:12, fontWeight:'900', color:theme.colors.navy, marginTop:8 },
  previewSub: { fontSize:10, lineHeight:15, color:'#687B91', marginTop:3 },
  removeImage: { flexDirection:'row', alignItems:'center', gap:6, alignSelf:'flex-end', padding:8 },
  removeImageText: { color:theme.colors.danger, fontSize:11, fontWeight:'800' },
  notice: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, backgroundColor: '#F0F6FC', borderColor: '#DCE8F3', borderWidth: 1, borderRadius: 13, padding: 12, marginBottom: 10 },
  noticeText: { flex: 1, fontSize: 11, lineHeight: 17, color: '#52677D' },
  errorBox: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, backgroundColor: '#FFF3F2', borderWidth: 1, borderColor: '#F4D8D5', borderRadius: 12, padding: 11, marginBottom: 10 },
  errorText: { flex: 1, fontSize: 11, lineHeight: 16, color: theme.colors.danger },
  avatarStage: { flex: 1, minHeight: 280, backgroundColor: '#EAF3FB', overflow: 'hidden', alignItems: 'center', justifyContent: 'center', borderWidth: 0, marginBottom: 0 },
  fullAvatarMotion: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center' },
  fullAvatar: { width: '100%', height: '100%' },
  avatarStatusPill: { position: 'absolute', top: 86, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 7, backgroundColor: 'rgba(255,255,255,0.94)', borderRadius: 20, paddingHorizontal: 13, paddingVertical: 8 },
  avatarStatusText: { color: '#29435B', fontSize: 11, fontWeight: '800' },
  subtitlePanel: { position: 'absolute', left: 12, right: 12, bottom: 12, backgroundColor: 'rgba(10,31,51,0.88)', borderRadius: 16, paddingHorizontal: 15, paddingVertical: 12, borderWidth: 1, borderColor: 'rgba(255,255,255,0.28)' },
  subtitleName: { color: '#A9D6FA', fontSize: 9, fontWeight: '900', letterSpacing: 0.8, marginBottom: 5 },
  subtitleText: { color: 'white', fontSize: 14, lineHeight: 21, fontWeight: '600' },
  controls: { gap: 7, paddingTop: 9, paddingHorizontal: 12, backgroundColor: '#F6F9FC' },
  composer: { flexDirection: 'row', alignItems: 'flex-end', gap: 7, backgroundColor: 'white', borderWidth: 1, borderColor: '#DCE5EE', borderRadius: 20, padding: 7, shadowColor: '#163B5C', shadowOpacity: 0.035, shadowRadius: 5, shadowOffset: { width: 0, height: 2 }, elevation: 1 },
  input: { flex: 1, minHeight: 52, maxHeight: 112, color: '#26384B', fontSize: 14, paddingHorizontal: 9, paddingVertical: 11, textAlignVertical: 'center' },
  callIconButton: { width: 52, height: 52, borderRadius: 16, backgroundColor: '#EAF3FB', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#D7E6F3' },
  callActive: { backgroundColor: '#159B65', borderColor: '#159B65' },
  sendButton: { width: 52, height: 52, borderRadius: 16, backgroundColor: theme.colors.blue, alignItems: 'center', justifyContent: 'center' },
  disabled: { opacity: 0.48 },
  hint: { textAlign: 'center', fontSize: 10, lineHeight: 15, color: '#78899B' },
  footer: { textAlign: 'center', fontSize: 9, lineHeight: 14, color: '#8291A2', paddingTop: 5, paddingHorizontal: 10 },
  donationBackdrop: { flex: 1, backgroundColor: 'rgba(13,35,57,0.58)', justifyContent: 'center', alignItems: 'center', padding: 20 },
  donationCard: { width: '100%', maxWidth: 420, backgroundColor: 'white', borderRadius: 23, padding: 22, alignItems: 'center', borderWidth: 1, borderColor: '#DCE8F3' },
  donationIcon: { width: 52, height: 52, borderRadius: 17, backgroundColor: '#EAF3FB', alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  donationEyebrow: { color: theme.colors.blue, fontSize: 9, fontWeight: '900', letterSpacing: 1.1, textAlign: 'center' },
  donationTitle: { color: theme.colors.navy, fontSize: 19, fontWeight: '900', textAlign: 'center', lineHeight: 25, marginTop: 7 },
  donationText: { color: '#52677D', fontSize: 12, lineHeight: 18, textAlign: 'center', marginTop: 10 },
  donationAmount: { backgroundColor: '#EAF3FB', borderRadius: 14, paddingHorizontal: 24, paddingVertical: 10, marginTop: 13 },
  donationAmountText: { color: theme.colors.blue, fontSize: 24, fontWeight: '900' },
  donationMethod: { color: theme.colors.navy, fontSize: 12, fontWeight: '800', marginTop: 13 },
  donationPhone: { color: theme.colors.blue, fontSize: 18, fontWeight: '900', letterSpacing: 0.3, marginTop: 5 },
  donationNote: { color: '#687B91', fontSize: 10, lineHeight: 16, textAlign: 'center', marginTop: 13 },
  donationContinue: { width: '100%', backgroundColor: theme.colors.blue, borderRadius: 13, paddingVertical: 14, alignItems: 'center', marginTop: 17 },
  donationContinueText: { color: 'white', fontSize: 13, fontWeight: '900' },
  donationThanks: { color: '#8291A2', fontSize: 10, textAlign: 'center', marginTop: 11 },
});