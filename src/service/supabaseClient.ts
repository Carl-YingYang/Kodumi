/**
 * Optional Supabase client for the Kodumi Student App.
 *
 * Kodumi remains 100% offline-first: all progress lives in local SQLite and
 * nothing in the app depends on this module. When cloud sync for teacher
 * dashboards is enabled, call getSupabaseClient() from sync services only.
 *
 * Credentials come from EXPO_PUBLIC_* environment variables and must ALWAYS be
 * the public, publishable values (project URL + anon key). The anon key is safe
 * for mobile clients because every privileged table is guarded by Row Level
 * Security in the Supabase backend. Service role secrets never belong here.
 *
 * This module is intentionally not imported by any screen yet, so Metro does
 * not bundle @supabase/supabase-js into the APK until cloud sync is wired up.
 */

import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

let cachedClient: SupabaseClient | null = null;

export function isSupabaseConfigured(): boolean {
  return Boolean(supabaseUrl && supabaseAnonKey);
}

/**
 * Returns a lazily-created Supabase client, or null when the app is running
 * without cloud configuration (the default, fully offline mode).
 */
export function getSupabaseClient(): SupabaseClient | null {
  if (!supabaseUrl || !supabaseAnonKey) {
    return null;
  }
  if (!cachedClient) {
    cachedClient = createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
      },
    });
  }
  return cachedClient;
}
