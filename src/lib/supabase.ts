import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim() ?? '';
const supabasePublicKey = (
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ??
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_DEFAULT_KEY ??
  import.meta.env.VITE_SUPABASE_PUBLISHER_KEY ??
  import.meta.env.VITE_SUPABASE_ANON_KEY ??
  ''
).trim();

const PLACEHOLDER_KEYS = [
  'your-supabase-anon-key',
  'your-publishable-key',
  'your-supabase-publishable-key',
];

export const isSupabaseConfigured =
  Boolean(supabaseUrl) &&
  Boolean(supabasePublicKey) &&
  !supabaseUrl.includes('your-project-ref') &&
  !PLACEHOLDER_KEYS.some((placeholder) => supabasePublicKey.includes(placeholder));

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl, supabasePublicKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;
