import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

function b64url(bytes: Uint8Array) {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}
function encode(value: unknown) { return b64url(new TextEncoder().encode(JSON.stringify(value))); }
async function createToken(apiKey: string, secret: string, identity: string, name: string, roomName: string) {
  const now = Math.floor(Date.now() / 1000);
  const head = encode({ alg: 'HS256', typ: 'JWT' });
  const payload = encode({
    iss: apiKey, sub: identity, name, nbf: now, exp: now + 60 * 60,
    video: { roomJoin: true, room: roomName, canPublish: true, canSubscribe: true, canPublishData: true },
  });
  const input = head + '.' + payload;
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const signature = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(input)));
  return input + '.' + b64url(signature);
}
async function notifyOtherParticipant(admin: ReturnType<typeof createClient>, recipientId: string, conversationId: string, mode: string) {
  const [{ data: prefs }, { data: devices }] = await Promise.all([
    admin.from('notification_preferences').select('chat_updates').eq('user_id', recipientId).maybeSingle(),
    admin.from('device_push_tokens').select('id,expo_push_token').eq('user_id', recipientId),
  ]);
  if (prefs?.chat_updates === false || !devices?.length) return { accepted: 0 };
  const invalid: string[] = [];
  let accepted = 0;
  for (let offset = 0; offset < devices.length; offset += 100) {
    const batch = devices.slice(offset, offset + 100);
    try {
      const response = await fetch('https://exp.host/--/api/v2/push/send', {
        method: 'POST', headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify(batch.map((device: { expo_push_token: string }) => ({
          to: device.expo_push_token, sound: 'default', title: 'Chamada recebida · MEDLINK',
          body: mode === 'video' ? 'Está a receber uma videochamada.' : 'Está a receber uma chamada de voz.',
          channelId: 'default', priority: 'high',
          data: { type: 'incoming_call', conversation_id: conversationId, mode },
        }))),
      });
      const result = await response.json().catch(() => ({}));
      const tickets = Array.isArray(result?.data) ? result.data : [];
      tickets.forEach((ticket: { status?: string; details?: { error?: string } }, index: number) => {
        if (ticket.status === 'ok') accepted += 1;
        if (ticket.details?.error === 'DeviceNotRegistered' && batch[index]?.id) invalid.push(batch[index].id);
      });
    } catch { /* A call token remains valid if push delivery is unavailable. */ }
  }
  if (invalid.length) await admin.from('device_push_tokens').delete().in('id', invalid);
  return { accepted };
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'Method not allowed.' }, 405);
  const authorization = req.headers.get('Authorization') ?? '';
  const url = Deno.env.get('SUPABASE_URL');
  const anon = Deno.env.get('SUPABASE_ANON_KEY');
  const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const apiKey = Deno.env.get('LIVEKIT_API_KEY');
  const apiSecret = Deno.env.get('LIVEKIT_API_SECRET');
  if (!authorization || !url || !anon || !service) return json({ error: 'Autenticação indisponível.' }, 503);
  if (!apiKey || !apiSecret) return json({ error: 'Credenciais LiveKit não configuradas no servidor.' }, 503);

  const authClient = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: auth, error: authError } = await authClient.auth.getUser(authorization.replace(/^Bearer\s+/i, ''));
  if (authError || !auth.user) return json({ error: 'Sessão inválida.' }, 401);

  let payload: { conversation_id?: string; mode?: string; notify_recipient?: boolean };
  try { payload = await req.json(); } catch { return json({ error: 'Pedido inválido.' }, 400); }
  if (!payload.conversation_id || !['voice', 'video'].includes(payload.mode ?? '')) return json({ error: 'Conversa ou tipo de chamada inválido.' }, 422);

  const admin = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: conversation, error } = await admin.from('health_private_conversations')
    .select('id,patient_id,professional_user_id').eq('id', payload.conversation_id).maybeSingle();
  if (error || !conversation) return json({ error: 'Conversa privada não encontrada.' }, 404);
  if (conversation.patient_id !== auth.user.id && conversation.professional_user_id !== auth.user.id) return json({ error: 'Não pertence a esta conversa.' }, 403);

  const { data: profile } = await admin.from('profiles').select('full_name').eq('id', auth.user.id).maybeSingle();
  const roomName = 'medlink-private-' + conversation.id;
  try {
    const participantToken = await createToken(apiKey, apiSecret, 'medlink-user-' + auth.user.id, profile?.full_name || 'Utilizador MEDLINK', roomName);
    const recipientId = conversation.patient_id === auth.user.id ? conversation.professional_user_id : conversation.patient_id;
    const notification = payload.notify_recipient === false
      ? { accepted: 0, skipped: 'incoming_call' }
      : await notifyOtherParticipant(admin, recipientId, conversation.id, payload.mode);
    return json({ server_url: 'wss://medlink-aur6wvai.livekit.cloud', participant_token: participantToken, room_name: roomName, mode: payload.mode, notification });
  } catch {
    return json({ error: 'Não foi possível criar a ligação segura.' }, 500);
  }
});
