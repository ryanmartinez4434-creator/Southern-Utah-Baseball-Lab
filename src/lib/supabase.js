import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim();
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim();

const validPublicKey = (key) => Boolean(
  key && (key.startsWith('sb_publishable_') || /^eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(key))
);

export const supabaseConfigured = Boolean(
  supabaseUrl?.startsWith('https://') &&
  validPublicKey(supabaseAnonKey)
);

export const supabase = supabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;

export function getMissingSupabaseConfig() {
  if (!supabaseConfigured) {
    return 'Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in the local .env file. Use the existing project URL and public anon/publishable key.';
  }
  return null;
}
