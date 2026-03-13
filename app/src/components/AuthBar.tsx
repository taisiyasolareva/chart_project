'use client';

import { useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import { supabase } from '@/lib/supabase';

export function AuthBar() {
  const { user, loading, error, isApprovedUser, isAdmin } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [sending, setSending] = useState(false);
  const [info, setInfo] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  async function handlePasswordLogin(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) return;

    setSending(true);
    setInfo(null);
    setAuthError(null);

    try {
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: trimmedEmail,
        password,
      });

      if (signInError) {
        throw signInError;
      }

    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to sign in';
      setAuthError(message);
    } finally {
      setSending(false);
    }
  }

  async function handleLogout() {
    await supabase.auth.signOut();
  }

  return (
    <header className="pointer-events-none absolute inset-x-0 top-0 z-20 flex justify-end p-4">
      <div className="pointer-events-auto flex items-center gap-4 rounded-lg bg-black/60 px-4 py-2 text-xs backdrop-blur">
        {loading ? (
          <span>Checking access…</span>
        ) : user ? (
          <>
            <div className="flex flex-col">
              <span className="font-medium">{user.email}</span>
              <span className="text-[11px] text-gray-300">
                {isAdmin
                  ? 'Admin (full access)'
                  : isApprovedUser
                  ? 'Approved viewer'
                  : 'Signed in, awaiting approval'}
              </span>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="rounded bg-white/10 px-3 py-1 text-xs font-medium hover:bg-white/20"
            >
              Logout
            </button>
          </>
        ) : (
          <form onSubmit={handlePasswordLogin} className="flex items-center gap-2">
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email"
              className="w-44 rounded bg-white/10 px-2 py-1 text-xs text-white placeholder-white/60 focus:outline-none focus:ring-1 focus:ring-pink-500"
            />
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Password"
              className="w-32 rounded bg-white/10 px-2 py-1 text-xs text-white placeholder-white/60 focus:outline-none focus:ring-1 focus:ring-pink-500"
            />
            <button
              type="submit"
              disabled={sending}
              className="rounded bg-pink-600 px-3 py-1 text-xs font-medium hover:bg-pink-500 disabled:opacity-60"
            >
              {sending ? 'Signing in…' : 'Sign in'}
            </button>
          </form>
        )}

        {(error || authError || info) && (
          <div className="ml-2 text-[11px]">
            {error && <span className="text-red-300">{error}</span>}
            {authError && <span className="text-red-300">{authError}</span>}
            {info && <span className="text-emerald-300">{info}</span>}
          </div>
        )}
      </div>
    </header>
  );
}

