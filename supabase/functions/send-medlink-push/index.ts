import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

Deno.serve(async (request: Request) => {
  if (request.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }
  if (request.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const authorization = request.headers.get('Authorization');
  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  if (!authorization || !supabaseUrl || !anonKey) {
    return new Response(JSON.stringify({ error: 'Authentication is required.' }), {
      status: 401,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const client = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: authData, error: authError } = await client.auth.getUser();
  if (authError || !authData.user) {
    return new Response(JSON.stringify({ error: 'Invalid session.' }), {
      status: 401,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  let payload: { action?: string };
  try {
    payload = await request.json();
  } catch {
    return new Response(JSON.stringify({ error: 'Invalid JSON body.' }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
  if (payload.action !== 'test') {
    return new Response(JSON.stringify({ error: 'Unsupported notification action.' }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const { data: tokens, error: tokenError } = await client
    .from('device_push_tokens')
    .select('expo_push_token')
    .eq('user_id', authData.user.id);
  if (tokenError) {
    return new Response(JSON.stringify({ error: 'Could not read device registrations.' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
  if (!tokens?.length) {
    return new Response(JSON.stringify({ error: 'No registered device token. Enable notifications on this device first.' }), {
      status: 409,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const messages = tokens.map((row: { expo_push_token: string }) => ({
    to: row.expo_push_token,
    sound: 'default',
    title: 'MEDLINK',
    body: 'As notificações deste dispositivo estão configuradas.',
    channelId: 'default',
    data: { url: '/(tabs)/emergency-settings', type: 'test' },
    priority: 'high',
  }));

  const results = [];
  for (let offset = 0; offset < messages.length; offset += 100) {
    const response = await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers: { 'Accept': 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify(messages.slice(offset, offset + 100)),
    });
    const result = await response.json();
    if (!response.ok) {
      return new Response(JSON.stringify({ error: 'Expo Push Service rejected the request.', details: result }), {
        status: 502,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    results.push(...(result.data ?? []));
  }

  const failures = results.filter((ticket: { status?: string }) => ticket.status !== 'ok');
  return new Response(JSON.stringify({
    submitted: results.length,
    accepted: results.length - failures.length,
    failures,
    note: 'Accepted by Expo Push Service; final device delivery must be verified with push receipts and a real device.',
  }), {
    status: failures.length ? 207 : 200,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
});