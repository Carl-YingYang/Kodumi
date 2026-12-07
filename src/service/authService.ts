/**
 * Player authentication service for the Kodumi mobile app.
 *
 * All calls go through the shared Supabase project (EXPO_PUBLIC_* env vars).
 * The client only ever sends safe, non-privileged metadata (display_name);
 * the backend trigger assigns the internal 'student' role and ignores any
 * client-provided role, so there is no way to self-promote from the app.
 *
 * Guest mode is never affected: without configuration or a session every
 * function here is inert and local learning keeps working.
 */

import { getSupabaseClient, isSupabaseConfigured } from './supabaseClient';

export interface PlayerProfile {
  id: string;
  /** Internal role value: always 'student' for Player accounts. */
  role: 'student' | 'teacher';
  display_name: string;
  created_at: string;
}

export interface SignUpResult {
  ok: boolean;
  /**
   * Defensive only: email confirmations are DISABLED server-side, so a fresh
   * sign-up returns a session immediately. This stays true just in case a
   * project is (re)configured to require confirmation (no session returned).
   */
  confirmationPending: boolean;
  error: string | null;
}

export type AuthError =
  | 'not_configured'
  | 'invalid_credentials'
  | 'email_in_use'
  | 'weak_password'
  | 'email_not_confirmed'
  | 'rate_limited'
  | 'network'
  | 'unknown';

function mapAuthError(message: string): AuthError {
  const value = (message ?? '').toLowerCase();
  if (value.includes('invalid login credentials')) return 'invalid_credentials';
  if (value.includes('already registered') || value.includes('already been registered')) return 'email_in_use';
  if (value.includes('password') && (value.includes('weak') || value.includes('at least'))) return 'weak_password';
  if (value.includes('email not confirmed') || value.includes('not confirmed')) return 'email_not_confirmed';
  if (value.includes('too many') || value.includes('rate')) return 'rate_limited';
  if (value.includes('fetch') || value.includes('network')) return 'network';
  return 'unknown';
}

export const AUTH_ERROR_MESSAGES: Record<AuthError, string> = {
  not_configured: 'Cloud features are not configured on this device.',
  invalid_credentials: 'Email or password is incorrect.',
  email_in_use: 'That email already has a Player account. Try signing in.',
  weak_password: 'Use at least 8 characters with a letter and a number.',
  email_not_confirmed: 'Confirm your email first - check your inbox.',
  rate_limited: 'Too many attempts. Please wait a moment and try again.',
  network: 'Could not reach Kodumi cloud. Check your connection.',
  unknown: 'Something went wrong. Please try again.',
};

export function canUseCloud(): boolean {
  return isSupabaseConfigured();
}

/**
 * Creates a Player account. The server always assigns the Player role.
 * With email confirmations disabled the session comes back immediately;
 * `confirmationPending` remains as a defensive signal (no session returned).
 */
export async function signUpPlayer(input: {
  email: string;
  password: string;
  displayName: string;
}): Promise<SignUpResult> {
  const client = getSupabaseClient();
  if (!client) {
    return { ok: false, confirmationPending: false, error: AUTH_ERROR_MESSAGES.not_configured };
  }
  const { data, error } = await client.auth.signUp({
    email: input.email.trim(),
    password: input.password,
    options: {
      // Safe display metadata only - never a role.
      data: { display_name: input.displayName.trim() },
    },
  });
  if (error) {
    return { ok: false, confirmationPending: false, error: AUTH_ERROR_MESSAGES[mapAuthError(error.message)] };
  }
  // Defensive: only true when a project still requires email confirmation.
  const confirmationPending = !data.session;
  return { ok: true, confirmationPending, error: null };
}

export async function signInPlayer(email: string, password: string): Promise<{ ok: boolean; error: string | null }> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: AUTH_ERROR_MESSAGES.not_configured };
  const { error } = await client.auth.signInWithPassword({
    email: email.trim(),
    password,
  });
  if (error) {
    return { ok: false, error: AUTH_ERROR_MESSAGES[mapAuthError(error.message)] };
  }
  return { ok: true, error: null };
}

export async function signOutPlayer(): Promise<void> {
  const client = getSupabaseClient();
  if (!client) return;
  await client.auth.signOut();
}

export async function sendPasswordReset(email: string): Promise<{ ok: boolean; error: string | null }> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: AUTH_ERROR_MESSAGES.not_configured };
  const { error } = await client.auth.resetPasswordForEmail(email.trim());
  if (error) {
    return { ok: false, error: AUTH_ERROR_MESSAGES[mapAuthError(error.message)] };
  }
  return { ok: true, error: null };
}

/** Sets a new password for the signed-in Player (recovery flow). */
export async function updatePlayerPassword(newPassword: string): Promise<{ ok: boolean; error: string | null }> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: AUTH_ERROR_MESSAGES.not_configured };
  const { error } = await client.auth.updateUser({ password: newPassword });
  if (error) {
    return { ok: false, error: AUTH_ERROR_MESSAGES[mapAuthError(error.message)] };
  }
  return { ok: true, error: null };
}

export async function getCurrentUser(): Promise<{ id: string; email: string | null } | null> {
  const client = getSupabaseClient();
  if (!client) return null;
  const { data } = await client.auth.getUser();
  if (!data.user) return null;
  return { id: data.user.id, email: data.user.email ?? null };
}

/** Reads the Player's profile row (role comes from the server, never the client). */
export async function getOwnProfile(userId: string): Promise<PlayerProfile | null> {
  const client = getSupabaseClient();
  if (!client) return null;
  const { data, error } = await client
    .from('profiles')
    .select('id, role, display_name, created_at')
    .eq('id', userId)
    .maybeSingle();
  if (error || !data) return null;
  return data as PlayerProfile;
}
