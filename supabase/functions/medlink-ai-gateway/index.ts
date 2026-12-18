import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json; charset=utf-8",
};

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: corsHeaders });
}

function getPublishableKey(): string {
  const legacy = Deno.env.get("SUPABASE_ANON_KEY") ?? Deno.env.get("SUPABASE_PUBLISHABLE_KEY");
  if (legacy) return legacy;
  const names = Deno.env.get("SUPABASE_PUBLISHABLE_KEYS");
  if (names) {
    try {
      const parsed = JSON.parse(names) as Record<string, string>;
      const envName = parsed.default;
      if (envName) return Deno.env.get(envName) ?? "";
    } catch {
      return "";
    }
  }
  return "";
}

async function authenticate(req: Request): Promise<boolean> {
  const authorization = req.headers.get("Authorization");
  const projectUrl = Deno.env.get("SUPABASE_URL");
  const publishableKey = getPublishableKey();
  if (!authorization?.startsWith("Bearer ") || !projectUrl || !publishableKey) return false;

  try {
    const response = await fetch(projectUrl.replace(/\/+$/, "") + "/auth/v1/user", {
      headers: { apikey: publishableKey, Authorization: authorization },
    });
    if (!response.ok) return false;
    const user = await response.json();
    return typeof user?.id === "string" && user.id.length > 0;
  } catch {
    return false;
  }
}

function backendConfig() {
  const baseUrl = (Deno.env.get("MEDLINK_BRAIN_URL") ?? "").trim().replace(/\/+$/, "");
  const apiKey = Deno.env.get("MEDLINK_BRAIN_API_KEY") ?? "";
  return { baseUrl, apiKey };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ detail: "Method not allowed." }, 405);

  if (!(await authenticate(req))) {
    return json({ detail: "É necessário iniciar sessão numa conta MEDLINK válida." }, 401);
  }

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return json({ detail: "Pedido JSON inválido." }, 400);
  }

  const action = body.action;
  if (action !== "health" && action !== "complete") {
    return json({ detail: "Acção não suportada." }, 400);
  }

  const { baseUrl, apiKey } = backendConfig();
  if (!baseUrl || !apiKey) {
    if (action === "health") {
      return json({
        service: "medlink-ai-gateway",
        status: "offline",
        model_loaded: false,
        checkpoint_configured: false,
        clinical_validation: false,
        reason: "brain_backend_not_configured",
      });
    }
    return json({
      detail: "O servidor MEDLINK Brain ainda não foi configurado. Nenhuma resposta de IA foi gerada.",
      research_only: true,
      clinical_validation: false,
    }, 503);
  }

  if (action === "health") {
    try {
      const response = await fetch(baseUrl + "/health", {
        headers: { Authorization: "Bearer " + apiKey },
        signal: AbortSignal.timeout(10000),
      });
      if (!response.ok) {
        return json({
          service: "medlink-ai-gateway",
          status: "offline",
          model_loaded: false,
          checkpoint_configured: false,
          clinical_validation: false,
          reason: "brain_health_check_failed",
        });
      }
      const health = await response.json();
      return json({
        service: "medlink-ai-gateway",
        status: health?.status === "ready" && health?.model_loaded === true ? "ready" : "offline",
        model_loaded: health?.model_loaded === true,
        checkpoint_configured: health?.checkpoint_configured === true,
        clinical_validation: false,
      });
    } catch {
      return json({
        service: "medlink-ai-gateway",
        status: "offline",
        model_loaded: false,
        checkpoint_configured: false,
        clinical_validation: false,
        reason: "brain_unreachable",
      });
    }
  }

  const message = typeof body.message === "string" ? body.message.trim() : "";
  if (!message || message.length > 1000) {
    return json({ detail: "A mensagem deve conter entre 1 e 1.000 caracteres." }, 400);
  }

  try {
    const prompt = "Utilizador: " + message + "\nMEDLINK:";
    const response = await fetch(baseUrl + "/complete", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + apiKey,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({ prompt, max_new_tokens: 120 }),
      signal: AbortSignal.timeout(30000),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      return json({
        detail: response.status === 503
          ? "O MEDLINK Brain está offline ou ainda não tem um checkpoint carregado."
          : "O motor MEDLINK Brain não conseguiu processar esta mensagem.",
        research_only: true,
        clinical_validation: false,
      }, response.status === 503 ? 503 : 502);
    }
    if (typeof result?.text !== "string" || !result.text.trim()) {
      return json({ detail: "O motor não produziu texto nesta tentativa." }, 502);
    }
    return json({
      text: result.text,
      research_only: true,
      clinical_validation: false,
      notice: "Continuação de texto experimental; não é aconselhamento médico.",
    });
  } catch {
    return json({
      detail: "Não foi possível contactar o motor MEDLINK Brain.",
      research_only: true,
      clinical_validation: false,
    }, 502);
  }
});
