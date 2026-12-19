import { createClient } from '@supabase/supabase-js';

// Public anon credentials from the KONECTA application configuration.
// RLS/RPC on the KONECTA project limits this client to explicitly shared public posts.
const KONECTA_URL = 'https://rrczdshxyuamtomuswmv.supabase.co';
const KONECTA_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJyY3pkc2h4eXVhbXRvbXVzd212Iiwicm9sZSI6ImFub24iLCJpYXQi:1793369381,';
