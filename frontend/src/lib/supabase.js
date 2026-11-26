import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || '';
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || '';

const isConfigured = Boolean(
  supabaseUrl &&
  supabaseAnonKey &&
  !supabaseUrl.includes('your-project-id') &&
  !supabaseAnonKey.includes('your_supabase_anon')
);

if (!isConfigured && typeof window !== 'undefined') {
  console.info(
    'Supabase credentials not configured in frontend/.env. Running in guest-only mode until Supabase credentials are provided.'
  );
}

// Client configuration with secure persistence and auto token refresh
export const supabase = createClient(
  supabaseUrl || 'https://placeholder.supabase.co',
  supabaseAnonKey || 'placeholder-anon-key',
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      storageKey: 'resume_ai_auth_session',
    },
  }
);

export const isSupabaseConfigured = isConfigured;

