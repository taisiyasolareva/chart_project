'use client';

import { useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';

// Simple inline form for adding new nodes (people, events, places, etc.)
// to the `nodes` table. Realtime subscriptions in `useGraphData` will ensure
// the graph updates automatically after inserts.
export function AddNodeForm() {
  const { loading: authLoading, isApprovedUser } = useAuth();

  const [label, setLabel] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const disabled = authLoading || !isApprovedUser || loading;

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (disabled) return;

    const trimmedLabel = label.trim();
    if (!trimmedLabel) return;

    setLoading(true);
    setError(null);

    try {
      const { error: insertError } = await supabase.from('nodes').insert({
        label: trimmedLabel,
        // For now we only support people as nodes in the UI.
        type: 'person',
      });

      if (insertError) {
        throw insertError;
      }

      // Reset only the label; keep the last-selected type for faster entry.
      setLabel('');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to add node';
      setError(message);
      console.error('AddNodeForm error:', err);
    } finally {
      setLoading(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="flex flex-wrap items-center gap-2 rounded-lg bg-white/10 p-4 backdrop-blur"
    >
      <input
        type="text"
        value={label}
        onChange={(e) => setLabel(e.target.value)}
        placeholder="Name"
        disabled={disabled}
        className="min-w-0 flex-1 rounded bg-white/20 px-3 py-2 text-sm text-white placeholder-white/60 disabled:cursor-not-allowed disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-pink-500"
      />

      <button
        type="submit"
        disabled={disabled}
        className="rounded bg-pink-600 px-4 py-2 text-sm font-medium text-white hover:bg-pink-500 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {loading ? 'Adding…' : 'Add'}
      </button>

      {!authLoading && !isApprovedUser && (
        <p className="w-full text-xs text-yellow-200">
          Sign in and be approved to add people and connections.
        </p>
      )}

      {error && <p className="w-full text-xs text-red-300">{error}</p>}
    </form>
  );
}


