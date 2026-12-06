/**
 * Supabase client for the Kodumi Player mobile app.
 *
 * Kodumi remains offline-first: all progress lives in local SQLite and
 * nothing in the app depends on this module. When cloud features are used
 * (Player account, Game Master connection, progress sync), they all go
 * through getSupabaseClient().
 *
 * Credentials come from EXPO_PUBLIC_* environment variables and must ALWAYS
 * be the public, publishable values (project URL + anon key). The anon key is
 * safe for mobile clients because every privileged table is guarded by Row
 * Level Security in the Supabase backend. Service role secrets never belong
 * here.
 *
 * Auth sessions persist through a small expo-sqlite-backed storage adapter
 * (browser localStorage does not exist in React Native), so a signed-in
 * Player stays signed in across app restarts.
 */

import { createClient, type SupabaseClient, type Session } from '@supabase/supabase-js';

import { getDb } from '@/database/database';

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

let cachedClient: SupabaseClient | null = null;

export function isSupabaseConfigured(): boolean {
  return Boolean(supabaseUrl && supabaseAnonKey);
}

const AUTH_STORAGE_PREFIX = 'supabase.auth.';

/**
 * Minimal storage adapter backed by the app's settings key/value table.
 * Errors are swallowed on purpose: an unreadable local database must never
 * crash the cloud client - it only means the session is not persisted.
 */
const sqliteAuthStorage = {
  getItem(key: string): string | null {
    try {
      const row = getDb().getFirstSync<{ value: string }>(
        'SELECT value FROM settings WHERE key = ?',
        [AUTH_STORAGE_PREFIX + key],
      );
      return row?.value ?? null;
    } catch {
      return null;
    }
  },
  setItem(key: string, value: string): void {
    try {
      getDb().runSync(
        `INSERT INTO settings (key, value) VALUES (?, ?)
         ON CONFLICT (key) DO UPDATE SET value = excluded.value`,
        [AUTH_STORAGE_PREFIX + key, value],
      );
    } catch {
      // Persistence is best-effort; sign-in still works for this session.
    }
  },
  removeItem(key: string): void {
    try {
      getDb().runSync('DELETE FROM settings WHERE key = ?', [AUTH_STORAGE_PREFIX + key]);
    } catch {
      // Ignore.
    }
  },
};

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
        storage: sqliteAuthStorage,
        // React Native has no URL to detect; session restore is explicit.
        detectSessionInUrl: false,
      },
    });
  }
  return cachedClient;
}

/** Restores any persisted session (call once at app start). */
export async function restoreSession(): Promise<Session | null> {
  const client = getSupabaseClient();
  if (!client) return null;
  const { data } = await client.auth.getSession();
  return data.session;
}
