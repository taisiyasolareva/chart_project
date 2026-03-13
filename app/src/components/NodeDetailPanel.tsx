'use client';

import { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase';
import type { GraphNode } from '@/types/graph';
import { useAuth } from '@/context/AuthContext';

interface NodeDetailPanelProps {
  node: GraphNode | null;
  onClose: () => void;
  onUpdated: () => void;
}

export function NodeDetailPanel({ node, onClose, onUpdated }: NodeDetailPanelProps) {
  const { isApprovedUser } = useAuth();
  const [label, setLabel] = useState('');
  const [city, setCity] = useState('');
  const [lore, setLore] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!node) return;
    setLabel(node.label ?? '');
    const meta = (node.metadata || {}) as { city?: string; lore?: string };
    setCity(meta.city ?? '');
    setLore(meta.lore ?? '');
    setError(null);
  }, [node]);

  if (!node) return null;

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!node || !isApprovedUser) return;
    setSaving(true);
    setError(null);
    try {
      const { error: updateError } = await supabase
        .from('nodes')
        .update({
          label: label.trim(),
          metadata: { ...((node.metadata as object) || {}), city: city.trim() || null, lore: lore.trim() || null },
        })
        .eq('id', node.id);

      if (updateError) throw updateError;
      onUpdated();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed right-0 top-0 z-30 h-full w-80 border-l border-white/10 bg-[#0a0a0f]/95 p-4 shadow-xl backdrop-blur">
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h3 className="text-sm font-semibold text-white">Person details</h3>
          <p className="text-xs text-white/50">Edit name, city and lore.</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded px-2 py-1 text-white/70 hover:bg-white/10 hover:text-white"
        >
          ✕
        </button>
      </div>
      <form onSubmit={handleSave} className="flex flex-col gap-3">
        <div>
          <label className="mb-1 block text-xs text-white/70">Name</label>
          <input
            type="text"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            disabled={!isApprovedUser}
            className="w-full rounded bg-white/10 px-3 py-2 text-sm text-white disabled:opacity-60"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs text-white/70">City</label>
          <input
            type="text"
            value={city}
            onChange={(e) => setCity(e.target.value)}
            placeholder="e.g. Los Angeles"
            disabled={!isApprovedUser}
            className="w-full rounded bg-white/10 px-3 py-2 text-sm text-white placeholder-white/40 disabled:opacity-60"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs text-white/70">Lore / notes</label>
          <textarea
            value={lore}
            onChange={(e) => setLore(e.target.value)}
            placeholder="Additional info…"
            rows={4}
            disabled={!isApprovedUser}
            className="w-full resize-none rounded bg-white/10 px-3 py-2 text-sm text-white placeholder-white/40 disabled:opacity-60"
          />
        </div>
        {error && <p className="text-xs text-red-300">{error}</p>}
        {isApprovedUser && (
          <button
            type="submit"
            disabled={saving}
            className="rounded bg-pink-600 px-4 py-2 text-sm font-medium text-white hover:bg-pink-500 disabled:opacity-60"
          >
            {saving ? 'Saving…' : 'Save'}
          </button>
        )}
      </form>
    </div>
  );
}
