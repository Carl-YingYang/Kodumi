import { createClient, type SupabaseClient } from '@supabase/supabase-js';

/**
 * Supabase browser client for the Game Master Dashboard.
 *
 * Only public/publishable credentials (URL + anon key) are read here, from
 * VITE_* environment variables. The anon key is safe for browsers because all
 * privileged access is guarded by Row Level Security on the backend.
 * Secrets (service role) live exclusively in Supabase Edge Functions.
 */

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const isSupabaseConfigured = Boolean(url && anonKey);

/** Host of the configured project (shown read-only on the Account page). */
export const SUPABASE_PROJECT_HOST: string = (() => {
  if (!url) return '';
  try {
    return new URL(url).host;
  } catch {
    return '';
  }
})();

let client: SupabaseClient | null = null;

export function getSupabase(): SupabaseClient {
  if (!url || !anonKey) {
    throw new Error(
      'Supabase is not configured. Copy teacher-web/.env.example to .env.local and set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.',
    );
  }
  if (!client) {
    client = createClient(url, anonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    });
  }
  return client;
}
