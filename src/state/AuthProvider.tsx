import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';

import { getSupabaseClient } from '@/service/supabaseClient';
import { flushSyncQueue } from '@/service/syncService';
import {
  canUseCloud,
  getCurrentUser,
  getOwnProfile,
  type PlayerProfile,
} from '@/service/authService';

interface AuthUser {
  id: string;
  email: string | null;
}

interface AuthContextValue {
  /** Supabase env configured on this device. */
  configured: boolean;
  /** Signed-in Player account (null = guest mode). */
  user: AuthUser | null;
  /** Profile row from the cloud (null for guests / not yet loaded). */
  profile: PlayerProfile | null;
  loading: boolean;
  refresh: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [configured, setConfigured] = useState(canUseCloud());
  const [user, setUser] = useState<AuthUser | null>(null);
  const [profile, setProfile] = useState<PlayerProfile | null>(null);
  const [loading, setLoading] = useState(canUseCloud());

  const refresh = useCallback(async () => {
    if (!canUseCloud()) {
      setConfigured(false);
      setUser(null);
      setProfile(null);
      setLoading(false);
      return;
    }
    setConfigured(true);
    setLoading(true);
    try {
      const current = await getCurrentUser();
      setUser(current);
      setProfile(current ? await getOwnProfile(current.id) : null);
    } catch {
      // Network errors keep the previous state; guests keep working.
      setUser(null);
      setProfile(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // One-time auth bootstrap (external system: Supabase session storage).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refresh();
    const client = getSupabaseClient();
    if (!client) return undefined;
    const { data: sub } = client.auth.onAuthStateChange((event) => {
      void refresh();
      // New sign-in: drain any offline progress that piled up.
      if (event === 'SIGNED_IN') {
        void flushSyncQueue();
      }
    });
    return () => {
      sub.subscription.unsubscribe();
    };
  }, [refresh]);

  const value = useMemo<AuthContextValue>(
    () => ({ configured, user, profile, loading, refresh }),
    [configured, user, profile, loading, refresh],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
