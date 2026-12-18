import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Linking, PermissionsAndroid, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { AudioSession, LiveKitRoom, useLocalParticipant, useTracks, VideoTrack, isTrackReference } from '@livekit/react-native';
import { Track } from 'livekit-client';
import { supabase } from '@/lib/supabase';
import { theme } from '@/constants/theme';

type CallCredentials = { server_url: string; participant_token: string };

export default function PatientCallScreen() {
  const { conversationId, mode, incoming } = useLocalSearchParams<{ conversationId: string; mode?: string; incoming?: string }>();
  const videoMode = mode === 'video';
  const isIncoming = incoming === 'true';
  const [accepted, setAccepted] = useState(!isIncoming);
  const [credentials, setCredentials] = useState<CallCredentials | null>(null);
  const [loading, setLoading] = useState(!isIncoming);
  const [error, setError] = useState('');
  const [permissionSettings, setPermissionSettings] = useState(false);
  const [permissionRetry, setPermissionRetry] = useState(0);

  useEffect(() => {
    if (!accepted) return;
    let active = true;
    async function connect() {
      if (!supabase || !conversationId) { setError('Conversa indisponível.'); setLoading(false); return; }
      try {
        if (Platform.OS === 'android') {
          const permissions = videoMode
            ? [PermissionsAndroid.PERMISSIONS.RECORD_AUDIO, PermissionsAndroid.PERMISSIONS.CAMERA]
            : [PermissionsAndroid.PERMISSIONS.RECORD_AUDIO];
          const results = await PermissionsAndroid.requestMultiple(permissions);
          const audio = results[PermissionsAndroid.PERMISSIONS.RECORD_AUDIO];
          const camera = videoMode ? results[PermissionsAndroid.PERMISSIONS.CAMERA] : PermissionsAndroid.RESULTS.GRANTED;
          if (audio !== PermissionsAndroid.RESULTS.GRANTED || camera !== PermissionsAndroid.RESULTS.GRANTED) {
            const blocked = audio === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN || camera === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN;
            if (active) setPermissionSettings(blocked);
            const missing = audio !== PermissionsAndroid.RESULTS.GRANTED ? 'microfone' : 'câmara';
            throw new Error(blocked
              ? `O acesso ao ${missing} está bloqueado. Abra as definições do MEDLINK e autorize a permissão.`
              : `A permissão do ${missing} foi recusada. Toque em Tentar novamente para voltar a pedir.`);
          }
        }
        await AudioSession.startAudioSession();
        const { data, error: invokeError } = await supabase.functions.invoke('medlink-call-token', {
          body: { conversation_id: conversationId, mode: videoMode ? 'video' : 'voice', notify_recipient: incoming !== 'true' },
        });
        if (invokeError || !data?.server_url || !data?.participant_token) throw new Error(data?.error || invokeError?.message || 'Não foi possível iniciar a chamada.');
        if (active) setCredentials({ server_url: data.server_url, participant_token: data.participant_token });
      } catch (cause) {
        console.error('[MEDLINK call] ligação falhou', cause);
        if (active) setError(cause instanceof Error ? cause.message : 'Falha ao iniciar chamada.');
        await AudioSession.stopAudioSession().catch(() => undefined);
      } finally {
        if (active) setLoading(false);
      }
    }
    void connect();
    return () => { active = false; void AudioSession.stopAudioSession(); };
  }, [conversationId, videoMode, accepted, permissionRetry]);

  if (isIncoming && !accepted) return <View style={s.incomingPage}><View style={s.incomingAvatar}><Ionicons name={videoMode ? 'videocam' : 'call'} size={34} color="white"/></View><Text style={s.incomingTitle}>{videoMode ? 'Videochamada recebida' : 'Chamada de voz recebida'}</Text><Text style={s.incomingText}>Uma pessoa da sua conversa privada está a chamar. A câmara e o microfone só serão activados se aceitar.</Text><View style={s.incomingActions}><Pressable style={s.decline} onPress={()=>router.back()}><Ionicons name="call" size={20} color="white"/><Text style={s.incomingButtonText}>Recusar</Text></Pressable><Pressable style={s.accept} onPress={()=>{setLoading(true);setAccepted(true);}}><Ionicons name="call" size={20} color="white"/><Text style={s.incomingButtonText}>Aceitar</Text></Pressable></View></View>;
  if (loading) return <View style={s.loading}><ActivityIndicator color={theme.colors.blue} size="large"/><Text style={s.loadingText}>A preparar a chamada segura…</Text></View>;
  if (error || !credentials) return <View style={s.errorPage}><Ionicons name="call-outline" size={42} color={theme.colors.blue}/><Text style={s.errorTitle}>Chamada indisponível</Text><Text style={s.errorText}>{error || 'Não foi possível ligar.'}</Text>{permissionSettings ? <Pressable style={s.endButton} onPress={()=>void Linking.openSettings()}><Text style={s.endText}>Abrir permissões da aplicação</Text></Pressable> : error.includes('foi recusada') ? <Pressable style={s.endButton} onPress={()=>{setError('');setLoading(true);setPermissionRetry(v=>v+1);}}><Text style={s.endText}>Tentar novamente</Text></Pressable> : null}<Pressable style={[s.endButton,{backgroundColor:'#EAF3FB'}]} onPress={()=>router.back()}><Text style={[s.endText,{color:theme.colors.blue}]}>Voltar</Text></Pressable></View>;

  return <LiveKitRoom serverUrl={credentials.server_url} token={credentials.participant_token} connect={true} audio={true} video={videoMode} options={{ adaptiveStream: { pixelDensity: 'screen' } }}>
    <CallRoomControls videoMode={videoMode} onEnd={()=>router.back()}/>
  </LiveKitRoom>;
}

function CallRoomControls({ videoMode, onEnd }: { videoMode: boolean; onEnd: () => void }) {
  const tracks = useTracks([Track.Source.Camera]);
  const { localParticipant, isMicrophoneEnabled, isCameraEnabled } = useLocalParticipant();
  const remoteVideo = tracks.find(track => isTrackReference(track) && track.participant.identity !== localParticipant.identity);
  const localVideo = tracks.find(track => isTrackReference(track) && track.participant.identity === localParticipant.identity);

  return <View style={[s.callPage, videoMode && s.videoPage]}>
    {videoMode && remoteVideo && isTrackReference(remoteVideo) ? <VideoTrack trackRef={remoteVideo} style={s.remoteVideo}/> : <View style={s.identity}><View style={s.avatar}><Ionicons name="person" size={45} color="white"/></View><Text style={s.callTitle}>{videoMode ? 'A aguardar o vídeo do destinatário' : 'Chamada de voz'}</Text><Text style={s.callSub}>A ligação está activa enquanto o outro participante entra.</Text></View>}
    {videoMode && localVideo && isTrackReference(localVideo) && <View style={s.localVideo}><VideoTrack trackRef={localVideo} style={s.localTrack}/></View>}
    <View style={s.topLabel}><Text style={s.brand}>MEDLINK</Text><Text style={s.mode}>{videoMode ? 'VIDEOCHAMADA' : 'CHAMADA DE VOZ'}</Text></View>
    <View style={s.controls}>
      <Pressable style={s.control} onPress={()=>void localParticipant.setMicrophoneEnabled(!isMicrophoneEnabled)}><Ionicons name={isMicrophoneEnabled?'mic':'mic-off'} size={22} color="white"/><Text style={s.controlLabel}>{isMicrophoneEnabled?'Microfone':'Silenciado'}</Text></Pressable>
      {videoMode && <Pressable style={s.control} onPress={()=>void localParticipant.setCameraEnabled(!isCameraEnabled)}><Ionicons name={isCameraEnabled?'videocam':'videocam-off'} size={22} color="white"/><Text style={s.controlLabel}>{isCameraEnabled?'Câmara':'Câmara desligada'}</Text></Pressable>}
      <Pressable style={s.hangup} onPress={onEnd}><Ionicons name="call" size={24} color="white"/></Pressable>
    </View>
  </View>;
}

const s=StyleSheet.create({
 incomingPage:{flex:1,backgroundColor:'#10243B',alignItems:'center',justifyContent:'center',padding:28},incomingAvatar:{width:104,height:104,borderRadius:36,backgroundColor:theme.colors.blue,alignItems:'center',justifyContent:'center'},incomingTitle:{fontSize:22,fontWeight:'900',color:'white',marginTop:22,textAlign:'center'},incomingText:{fontSize:12,lineHeight:19,color:'#D3DFEA',textAlign:'center',marginTop:10},incomingActions:{flexDirection:'row',gap:22,marginTop:38},decline:{backgroundColor:'#D9434D',borderRadius:18,paddingHorizontal:20,paddingVertical:15,flexDirection:'row',alignItems:'center',gap:8},accept:{backgroundColor:'#159B65',borderRadius:18,paddingHorizontal:20,paddingVertical:15,flexDirection:'row',alignItems:'center',gap:8},incomingButtonText:{fontSize:12,fontWeight:'900',color:'white'},
 loading:{flex:1,backgroundColor:'#F4F8FC',alignItems:'center',justifyContent:'center',gap:12},loadingText:{fontSize:12,color:theme.colors.muted},
 errorPage:{flex:1,backgroundColor:'#F4F8FC',alignItems:'center',justifyContent:'center',padding:25},errorTitle:{fontSize:20,fontWeight:'900',color:theme.colors.navy,marginTop:15},errorText:{fontSize:12,color:theme.colors.muted,textAlign:'center',marginTop:8,lineHeight:18},endButton:{backgroundColor:theme.colors.blue,paddingHorizontal:28,paddingVertical:13,borderRadius:14,marginTop:22},endText:{color:'white',fontWeight:'900'},
 callPage:{flex:1,backgroundColor:'#11243B',justifyContent:'space-between'},videoPage:{backgroundColor:'#07182B'},remoteVideo:{...StyleSheet.absoluteFill},identity:{flex:1,alignItems:'center',justifyContent:'center',padding:28},avatar:{width:104,height:104,borderRadius:36,backgroundColor:theme.colors.blue,alignItems:'center',justifyContent:'center'},callTitle:{fontSize:18,fontWeight:'900',color:'white',marginTop:22,textAlign:'center'},callSub:{fontSize:11,color:'#D0DCE8',marginTop:8,textAlign:'center',lineHeight:17},
 topLabel:{position:'absolute',top:58,left:22},brand:{fontSize:17,fontWeight:'900',letterSpacing:1.6,color:'white'},mode:{fontSize:9,fontWeight:'900',letterSpacing:1.3,color:'#C6D8E9',marginTop:4},
 localVideo:{position:'absolute',right:16,top:55,width:104,height:145,borderRadius:15,overflow:'hidden',borderWidth:1,borderColor:'white'},localTrack:{width:'100%',height:'100%'},
 controls:{flexDirection:'row',justifyContent:'center',alignItems:'center',gap:20,paddingHorizontal:20,paddingBottom:42,paddingTop:18,backgroundColor:'rgba(4,18,34,0.72)'},control:{minWidth:70,alignItems:'center',gap:7},controlLabel:{fontSize:9,color:'white',fontWeight:'700'},hangup:{width:60,height:60,borderRadius:30,backgroundColor:'#D9434D',alignItems:'center',justifyContent:'center',transform:[{rotate:'135deg'}]}
});
