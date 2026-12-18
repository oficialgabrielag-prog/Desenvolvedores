export type MedlinkAIHealth = {
  service?: string;
  status?: 'ready' | 'offline' | string;
  model_loaded?: boolean;
  checkpoint_configured?: boolean;
  clinical_validation?: boolean;
  error?: string | null;
};

export type MedlinkAICompletion = {
  text: string;
  research_only: boolean;
  clinical_validation: boolean;
  notice?: string;
};

const baseUrl = (process.env.EXPO_PUBLIC_MEDLINK_AI_URL ?? '').trim().replace(/\\/+$/, '');

export const isMedlinkAIConfigured = Boolean(baseUrl);

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  if (!baseUrl) {
    throw new Error('O serviço MEDLINK AI ainda não foi configurado para esta compilação.');
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  try {
    const response = await fetch(`${baseUrl}${path}`, {
      ...init,
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
        ...init?.headers,
      },
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      const detail = typeof payload?.detail === 'string' ? payload.detail : `Erro HTTP ${response.status}`;
      throw new Error(detail);
    }
    return payload as T;
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      throw new Error('O serviço MEDLINK AI demorou demasiado tempo a responder.');
    }
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

export function checkMedlinkAI(): Promise<MedlinkAIHealth> {
  return request<MedlinkAIHealth>('/health');
}

export function sendToMedlinkAI(message: string): Promise<MedlinkAICompletion> {
  const prompt = `Utilizador: ${message.trim()}\\nMEDLINK:`;
  return request<MedlinkAICompletion>('/complete', {
    method: 'POST',
    body: JSON.stringify({ prompt, max_new_tokens: 120 }),
  });
}
