import { supabase } from '@/lib/supabase';

export type MedlinkAIHealth = {
  service?: string;
  status?: 'ready' | 'offline' | string;
  model_loaded?: boolean;
  checkpoint_configured?: boolean;
  clinical_validation?: boolean;
  reason?: string;
};

export type MedlinkAICompletion = {
  text: string;
  research_only: boolean;
  clinical_validation: boolean;
  notice?: string;
};

async function invoke<T>(body: Record<string, unknown>): Promise<T> {
  if (!supabase) {
    throw new Error('A ligação segura ao MEDLINK AI não está configurada.');
  }
  const { data, error } = await supabase.functions.invoke('medlink-ai-gateway', { body });
  if (error) {
    throw new Error(error.message || 'Não foi possível contactar o serviço MEDLINK AI.');
  }
  if (!data || typeof data !== 'object') {
    throw new Error('O serviço MEDLINK AI devolveu uma resposta inválida.');
  }
  return data as T;
}

export function checkMedlinkAI(): Promise<MedlinkAIHealth> {
  return invoke<MedlinkAIHealth>({ action: 'health' });
}

export function sendToMedlinkAI(message: string): Promise<MedlinkAICompletion> {
  return invoke<MedlinkAICompletion>({ action: 'complete', message: message.trim() });
}

export const isMedlinkAIConfigured = Boolean(supabase);
