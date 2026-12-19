import { createClient } from '@supabase/supabase-js';

// Public anon credentials from KONECTA's application configuration.
// Access is limited by the KONECTA RPC to public posts explicitly shared with MEDLINK.
const KONECTA_URL = 'https://rrczdshxyuamtomuswmv.supabase.co';
const KONECTA_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJyY3pkc2h4eXVhbXRvbXVzd212Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTMzNjkzODEsImV4cCI6MjEwODk0NTM4MX0.kNAHRVs4J5Z43ehGfutE6C9J0DmFzleoOxS2bi3ItCw';

export const konectaFeedClient = createClient(KONECTA_URL, KONECTA_ANON_KEY, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
});

export type KonectaSharedPost = {
  id: string;
  author_id: string;
  body: string;
  created_at: string;
  author_name: string;
  author_username: string | null;
  avatar_url: string | null;
  media: Array<{ url: string; mime_type: string | null; position: number }>;
};

export async function loadKonectaSharedPosts(limit = 50): Promise<KonectaSharedPost[]> {
  try {
    const { data, error } = await konectaFeedClient.rpc('medlink_shared_posts', { p_limit: limit });
    if (error) {
      console.warn('[MEDLINK] KONECTA feed unavailable:', error.message);
      return [];
    }
    return (data ?? []) as KonectaSharedPost[];
  } catch (cause) {
    console.warn('[MEDLINK] KONECTA feed request failed:', cause);
    return [];
  }
}
