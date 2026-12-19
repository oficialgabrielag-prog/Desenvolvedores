import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const LIVEKIT_URL = "wss://medlink-aur6wvai.livekit.cloud";
const AGENT_NAME = "medlink-brain";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function base64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function encodeJson(value: unknown): string {
  return base64Url(new TextEncoder().encode(JSON.stringify(value)));
}

async function signJwt(apiKey: string, apiSecret: string, userId: string, roomName: string, language: string, userContext: unknown): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const header = encodeJson({ alg: "HS256", typ: "JWT" });
  const payload = encodeJson({
    iss: apiKey,
    sub: `medlink-user-${userId}`,
    nbf: now,
    exp: now + 10 * 60,
    name: "Utilizador MEDLINK",
    video: { roomJoin: true, room: roomName, canPublish: true, canSubscribe: true, canPublishData: true },
    roomConfig: {
      agents: [{ agentName: AGENT_NAME, metadata: JSON.stringify({ user_id: userId, language, context: userContext }) }],
    },
  });
  const signingInput = `${header}.${payload}`;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(apiSecret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signature = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(signingInput)));
  return `${signingInput}.${base64Url(signature)}`;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const authHeader = req.headers.get("Authorization") ?? "";
  if (!authHeader.startsWith("Bearer ")) return json({ error: "Sessão necessária." }, 401);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const apiKey = Deno.env.get("LIVEKIT_API_KEY");
  const apiSecret = Deno.env.get("LIVEKIT_API_SECRET");
  if (!supabaseUrl || !anonKey) return json({ error: "Autenticação do servidor indisponível." }, 503);
  if (!apiKey || !apiSecret) return json({ error: "Configuração incompleta no Supabase: faltam LIVEKIT_API_KEY e/ou LIVEKIT_API_SECRET. O administrador deve configurar estas duas variáveis para activar texto e voz." }, 503);

  try {
    const userResponse = await fetch(`${supabaseUrl}/auth/v1/user`, {
      headers: { apikey: anonKey, Authorization: authHeader },
    });
    if (!userResponse.ok) return json({ error: "Sessão inválida ou expirada." }, 401);
    const user = await userResponse.json();
    if (typeof user?.id !== "string" || !user.id) return json({ error: "Utilizador inválido." }, 401);

    let requestedLanguage = 'pt-AO';
    try {
      const body = await req.json();
      if (typeof body?.language === 'string' && /^[a-zA-Z0-9-]{2,12}$/.test(body.language)) requestedLanguage = body.language;
    } catch { /* Default to Angolan Portuguese. */ }
    const roomName = `medlink-${user.id}-${crypto.randomUUID()}`;
    const contextResponse = await fetch(`${supabaseUrl}/rest/v1/rpc/medlink_user_sos_context`, {
      method: "POST",
      headers: {
        apikey: anonKey,
        Authorization: authHeader,
        "Content-Type": "application/json",
      },
      body: "{}",
    });
    const userContext = contextResponse.ok
      ? await contextResponse.json().catch(() => null)
      : null;
    const participantToken = await signJwt(apiKey, apiSecret, user.id, roomName, requestedLanguage, userContext);
    return json({ server_url: LIVEKIT_URL, participant_token: participantToken, room_name: roomName }, 200);
  } catch (_error) {
    return json({ error: "Não foi possível iniciar a sessão de voz." }, 500);
  }
});