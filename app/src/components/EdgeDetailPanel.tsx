'use client';

import { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase';
import type { GraphEdge, GraphNode, RelationshipType, RelationshipStatus } from '@/types/graph';
import { RELATIONSHIP_TYPE_LABELS } from '@/types/graph';
import { useAuth } from '@/context/AuthContext';

interface EdgeDetailPanelProps {
  edge: GraphEdge | null;
  nodes: GraphNode[];
  onClose: () => void;
  onUpdated: () => void;
}

export function EdgeDetailPanel({ edge, nodes, onClose, onUpdated }: EdgeDetailPanelProps) {
  const { isApprovedUser } = useAuth();
  const [relationshipType, setRelationshipType] = useState<RelationshipType>('romantic');
  const [relationshipStatus, setRelationshipStatus] = useState<RelationshipStatus>('current');
  const [lore, setLore] = useState('');
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sourceNode = nodes.find((n) => n.id === edge?.source);
  const targetNode = nodes.find((n) => n.id === edge?.target);

  useEffect(() => {
    if (!edge) return;
    setRelationshipType((edge.relationship_type as RelationshipType) || 'romantic');
    const status = (edge.metadata?.status as RelationshipStatus) || 'current';
    setRelationshipStatus(status);
    setLore((edge.metadata as { lore?: string })?.lore ?? '');
    setError(null);
  }, [edge]);

  if (!edge) return null;

  const dbEdgeId = String(edge.id).endsWith('_rev') ? String(edge.id).slice(0, -4) : edge.id;

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!edge || !isApprovedUser) return;
    setSaving(true);
    setError(null);
    try {
      const { error: updateError } = await supabase
        .from('edges')
        .update({
          relationship_type: relationshipType,
          metadata: {
            ...((edge.metadata as object) || {}),
            status: relationshipStatus,
            lore: lore.trim() || null,
          },
        })
        .eq('id', dbEdgeId);

      if (updateError) throw updateError;
      onUpdated();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!edge || !isApprovedUser) return;
    if (!confirm('Delete this connection?')) return;
    setDeleting(true);
    setError(null);
    try {
      const { error: deleteError } = await supabase.from('edges').delete().eq('id', dbEdgeId);
      if (deleteError) throw deleteError;
      onUpdated();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete');
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="fixed right-0 top-0 z-30 h-full w-80 border-l border-white/10 bg-[#0a0a0f]/95 p-4 shadow-xl backdrop-blur">
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h3 className="text-sm font-semibold text-white">Relationship details</h3>
          <p className="text-xs text-white/50">Edit type, status and notes.</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded px-2 py-1 text-white/70 hover:bg-white/10 hover:text-white"
        >
          ✕
        </button>
      </div>
      <p className="mb-4 text-sm text-white/80">
        {sourceNode?.label ?? '?'} ↔ {targetNode?.label ?? '?'}
      </p>
      <form onSubmit={handleSave} className="flex flex-col gap-3">
        <div>
          <label className="mb-1 block text-xs text-white/70">Relationship type</label>
          <select
            value={relationshipType}
            onChange={(e) => setRelationshipType(e.target.value as RelationshipType)}
            disabled={!isApprovedUser}
            className="w-full rounded bg-white/10 px-3 py-2 text-sm text-white disabled:opacity-60"
          >
            {(Object.entries(RELATIONSHIP_TYPE_LABELS) as [RelationshipType, string][]).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-xs text-white/70">Status</label>
          <select
            value={relationshipStatus}
            onChange={(e) => setRelationshipStatus(e.target.value as RelationshipStatus)}
            disabled={!isApprovedUser}
            className="w-full rounded bg-white/10 px-3 py-2 text-sm text-white disabled:opacity-60"
          >
            <option value="current">Current</option>
            <option value="ex">Ex</option>
            <option value="unclear">Unclear / complicated</option>
          </select>
        </div>
        <div>
          <label className="mb-1 block text-xs text-white/70">Lore / notes</label>
          <textarea
            value={lore}
            onChange={(e) => setLore(e.target.value)}
            placeholder="How they met, context…"
            rows={4}
            disabled={!isApprovedUser}
            className="w-full resize-none rounded bg-white/10 px-3 py-2 text-sm text-white placeholder-white/40 disabled:opacity-60"
          />
        </div>
        {error && <p className="text-xs text-red-300">{error}</p>}
        {isApprovedUser && (
          <div className="flex gap-2">
            <button
              type="submit"
              disabled={saving}
              className="flex-1 rounded bg-pink-600 px-4 py-2 text-sm font-medium text-white hover:bg-pink-500 disabled:opacity-60"
            >
              {saving ? 'Saving…' : 'Save'}
            </button>
            <button
              type="button"
              onClick={handleDelete}
              disabled={deleting}
              className="rounded border border-red-500/60 px-4 py-2 text-sm font-medium text-red-400 hover:bg-red-500/20 disabled:opacity-60"
            >
              {deleting ? 'Deleting…' : 'Delete'}
            </button>
          </div>
        )}
      </form>
    </div>
  );
}
