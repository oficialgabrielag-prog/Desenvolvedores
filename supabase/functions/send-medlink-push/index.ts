import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { sendFcmMessage } from '../_shared/fcm.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

Deno.serve(async (request: Request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (request.method !== 'POST') return json({ error: 'Method not allowed.' }, 405);

  const authorization = request.headers.get('Authorization') ?? '';
  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!authorization || !supabaseUrl || !anonKey || !serviceKey) {
    return json({ error: 'Authentication or server configuration is missing.' }, 401);
  }

  const authClient = createClient(supabaseUrl, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: authData, error: authError } = await authClient.auth.getUser(
    authorization.startsWith('Bearer ') ? authorization.slice(7) : authorization,
  );
  if (authError || !authData.user) return json({ error: 'Invalid session.' }, 401);

  let payload: { action?: string };
  try { payload = await request.json(); } catch { return json({ error: 'Invalid JSON body.' }, 400); }
  if (payload.action !== 'test') return json({ error: 'Unsupported notification action.' }, 400);

  const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: devices, error: deviceError } = await admin
    .from('device_push_tokens')
    .select('id,expo_push_token,fcm_token')
    .eq('user_id', authData.user.id);
  if (deviceError) return json({ error: 'Could not read device registrations.' }, 500);
  if (!devices?.length) return json({ error: 'No registered device token. Enable notifications first.' }, 409);

  const title = 'MEDLINK';
  const body = 'As notificações deste dispositivo estão configuradas.';
  const data = { url: '/(tabs)/emergency-settings', type: 'test' };
  let fcmAccepted = 0;
  let expoAccepted = 0;
  const failures: Array<{ provider: string; error: string }> = [];
  const invalidIds: string[] = [];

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
            channelId: 'default', data, priority: 'high',
          }),
        });
        const result = await response.json().catch(() => ({}));
        const ticket = Array.isArray(result?.data) ? result.data[0] : result?.data;
        if (response.ok && ticket?.status === 'ok') expoAccepted++;
        else failures.push({ provider: 'expo', error: ticket?.message ?? result?.errors?.[0]?.message ?? 'Expo Push rejected the request.' });
      } catch (error) {
        failures.push({ provider: 'expo', error: error instanceof Error ? error.message : String(error) });
      }
    }
  }

  if (invalidIds.length) await admin.from('device_push_tokens').delete().in('id', invalidIds);
  const accepted = fcmAccepted + expoAccepted;
  return json({
    submitted: devices.length,
    accepted,
    fcmAccepted,
    expoAccepted,
    failures,
    removedInvalidTokens: invalidIds.length,
    note: 'Acceptance by the provider is not proof of final device delivery.',
  }, accepted > 0 ? 200 : 502);
});
