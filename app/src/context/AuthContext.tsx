'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';

type Role = 'viewer' | 'admin';

interface AuthState {
  user: User | null;
  session: Session | null;
  loading: boolean;
  error: string | null;
  role: Role | null;
  approved: boolean | null;
  isAdmin: boolean;
  isApprovedUser: boolean;
}

const AuthContext = createContext<AuthState | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [role, setRole] = useState<Role | null>(null);
  const [approved, setApproved] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadUserAndRole = useCallback(async (currentSession: Session | null) => {
    if (!currentSession?.user) {
      setUser(null);
      setSession(null);
      setRole(null);
      setApproved(null);
      return;
    }

    setUser(currentSession.user);
    setSession(currentSession);

    try {
      const { data, error: rolesError } = await supabase
        .from('user_roles')
        .select('role, approved')
        .eq('user_id', currentSession.user.id)
        .maybeSingle();

      if (rolesError) {
        throw rolesError;
      }

      if (data) {
        setRole((data.role ?? 'viewer') as Role);
        setApproved(Boolean(data.approved));
      } else {
        setRole('viewer');
        setApproved(false);
      }

      setError(null);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to load user role';
      setError(message);
      setRole('viewer');
      setApproved(false);
    }
  }, []);

  useEffect(() => {
    let isCancelled = false;

    async function init() {
      setLoading(true);
      try {
        const {
          data: { session: initialSession },
          error: sessionError,
        } = await supabase.auth.getSession();

        if (sessionError) {
          throw sessionError;
        }

        if (isCancelled) return;
        await loadUserAndRole(initialSession);
      } catch (err) {
        if (isCancelled) return;
        const message = err instanceof Error ? err.message : 'Failed to initialize auth';
        setError(message);
      } finally {
        if (isCancelled) return;
        setLoading(false);
      }
    }

    void init();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, newSession) => {
      void loadUserAndRole(newSession);
    });

    return () => {
      isCancelled = true;
      subscription.unsubscribe();
    };
  }, [loadUserAndRole]);

  const value: AuthState = {
    user,
    session,
    loading,
    error,
    role,
    approved,
    isAdmin: role === 'admin',
    isApprovedUser: Boolean(approved),
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}

