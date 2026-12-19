import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { sendFcmMessage } from '../_shared/fcm.ts';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'Method not allowed.' }, 405);

  const authorization = req.headers.get('Authorization') ?? '';
  const url = Deno.env.get('SUPABASE_URL');
  const anon = Deno.env.get('SUPABASE_ANON_KEY');
  const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!authorization || !url || !anon || !service) return json({ error: 'Server configuration or authentication missing.' }, 500);

  const authClient = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
  const token = authorization.startsWith('Bearer ') ? authorization.slice(7) : '';
  const { data: auth, error: authError } = await authClient.auth.getUser(token);
  if (authError || !auth.user) return json({ error: 'Invalid session.' }, 401);

  let payload: { action?: string; conversation_id?: string; message_id?: string; comment_id?: string };
  try { payload = await req.json(); } catch { return json({ error: 'Invalid JSON body.' }, 400); }

  const admin = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });
  const senderId = auth.user.id;
  let recipientId = '';
  let preferenceColumn: 'chat_updates' | 'feed_updates';
  let title = '';
  let body = '';
  let data: Record<string, unknown>;

  if (payload.action === 'chat_message' && payload.conversation_id && payload.message_id) {
    const { data: conversation, error: conversationError } = await admin
      .from('health_private_conversations')
      .select('id,patient_id,professional_user_id')
      .eq('id', payload.conversation_id)
      .maybeSingle();
    if (conversationError || !conversation) return json({ error: 'Conversation not found.' }, 404);
    if (conversation.patient_id !== senderId && conversation.professional_user_id !== senderId) return json({ error: 'Not a conversation participant.' }, 403);
    const { data: message } = await admin.from('health_private_messages').select('id,sender_id')
      .eq('id', payload.message_id).eq('conversation_id', conversation.id).maybeSingle();
    if (!message || message.sender_id !== senderId) return json({ error: 'Message not found or not owned by sender.' }, 404);
    recipientId = conversation.patient_id === senderId ? conversation.professional_user_id : conversation.patient_id;
    preferenceColumn = 'chat_updates';
    title = 'Nova mensagem · MEDLINK';
    body = 'Recebeu uma nova mensagem privada.';
    data = { type: 'chat_message', url: '/(tabs)/feed', conversation_id: conversation.id };
  } else if (payload.action === 'feed_comment' && payload.comment_id) {
    const { data: comment } = await admin.from('health_feed_comments')
      .select('id,post_id,author_id,parent_comment_id').eq('id', payload.comment_id).maybeSingle();
    if (!comment || comment.author_id !== senderId) return json({ error: 'Comment not found or not owned by sender.' }, 404);
    let targetId = '';
    if (comment.parent_comment_id) {
      const { data: parent } = await admin.from('health_feed_comments').select('author_id').eq('id', comment.parent_comment_id).maybeSingle();
      targetId = parent?.author_id ?? '';
    } else {
      const { data: post } = await admin.from('health_feed_posts').select('author_id').eq('id', comment.post_id).maybeSingle();
      targetId = post?.author_id ?? '';
    }
    recipientId = targetId;
    preferenceColumn = 'feed_updates';
    title = 'Nova interacção · MEDLINK';
    body = comment.parent_comment_id ? 'Alguém respondeu ao seu comentário.' : 'Alguém comentou a sua publicação.';
    data = { type: 'feed_comment', url: '/(tabs)/feed', post_id: comment.post_id };
  } else {
    return json({ error: 'Unsupported notification event.' }, 400);
  }

  if (!recipientId || recipientId === senderId) return json({ sent: false, reason: 'no_other_recipient' });
  const { error: inboxError } = await admin.from('medlink_notifications').insert({
    user_id: recipientId, actor_id: senderId, title, body,
    notification_type: String(data.type ?? 'general'), data,
  });
  if (inboxError) return json({ error: 'Could not save the in-app notification.' }, 500);

  const { data: preferences, error: preferenceError } = await admin.from('notification_preferences')
    .select(preferenceColumn).eq('user_id', recipientId).maybeSingle();
  if (preferenceError) return json({ error: 'Could not read notification preferences.' }, 500);
  if (preferences?.[preferenceColumn] === false) return json({ sent: false, inboxSaved: true, reason: 'notifications_disabled' });

  const { data: devices, error: deviceError } = await admin.from('device_push_tokens')
    .select('id,expo_push_token,fcm_token').eq('user_id', recipientId);
  if (deviceError) return json({ error: 'Could not read device registrations.' }, 500);
  if (!devices?.length) return json({ sent: false, inboxSaved: true, reason: 'no_registered_device' });

  const invalidIds: string[] = [];
  let fcmAccepted = 0;
  let expoAccepted = 0;
  const failures: Array<{ provider: string; error: string }> = [];

  for (const device of devices) {
    if (device.fcm_token) {
      try {
        const result = await sendFcmMessage(device.fcm_token, { title, body, data });
        if (result.ok) fcmAccepted++;
        else {
          failures.push({ provider: 'fcm', error: result.error ?? 'FCM rejected the token.' });
          if (result.invalidToken) invalidIds.push(device.id);
        }
      } catch (error) {
        failures.push({ provider: 'fcm', error: error instanceof Error ? error.message : String(error) });
      }
    }
    if (device.expo_push_token) {
      try {
        const response = await fetch('https://exp.host/--/api/v2/push/send', {
          method: 'POST',
          headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
          body: JSON.stringify({
            to: device.expo_push_token, sound: 'default', title, body,
            channelId: 'default', priority: 'high', data,
          }),
        });
        const result = await response.json().catch(() => ({}));
        const ticket = Array.isArray(result?.data) ? result.data[0] : result?.data;
        if (response.ok && ticket?.status === 'ok') expoAccepted++;
        else failures.push({ provider: 'expo', error: ticket?.message ?? 'Expo Push rejected the request.' });
      } catch (error) {
        failures.push({ provider: 'expo', error: error instanceof Error ? error.message : String(error) });
      }
    }
  }

  if (invalidIds.length) await admin.from('device_push_tokens').delete().in('id', invalidIds);
  return json({
    sent: fcmAccepted + expoAccepted > 0,
    inboxSaved: true,
    fcmAccepted,
    expoAccepted,
    failures,
    removedInvalidTokens: invalidIds.length,
  });
});
