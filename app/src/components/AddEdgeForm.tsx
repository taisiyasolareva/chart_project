'use client';

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import type {
  Node,
  RelationshipType,
  RelationshipStatus,
} from '@/types/graph';
import { RELATIONSHIP_TYPE_LABELS } from '@/types/graph';
import { useAuth } from '@/context/AuthContext';
import { PersonSelect } from './PersonSelect';

// Form for creating relationships (edges) (edges) between existing nodes.
// It loads all nodes once on mount and lets the user pick "from" and "to"
// along with a relationship type.
export function AddEdgeForm() {
  const { loading: authLoading, isApprovedUser } = useAuth();

  const [nodes, setNodes] = useState<Node[]>([]);
  const [sourceId, setSourceId] = useState('');
  const [targetId, setTargetId] = useState('');
  const [relationshipType, setRelationshipType] = useState<RelationshipType>('romantic');
  const [relationshipStatus, setRelationshipStatus] = useState<RelationshipStatus>('current');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const disabled = authLoading || !isApprovedUser || loading;

  // Load available nodes so the user can connect them.
  useEffect(() => {
    if (!isApprovedUser) {
      return;
    }

    let isCancelled = false;

    async function loadNodes() {
      try {
        const { data, error: fetchError } = await supabase.from('nodes').select('*');

        if (fetchError) {
          throw fetchError;
        }

        if (!isCancelled) {
          setNodes((data || []) as Node[]);
        }
      } catch (err) {
        if (isCancelled) return;
        const message = err instanceof Error ? err.message : 'Failed to load nodes';
        setError(message);
        console.error('AddEdgeForm loadNodes error:', err);
      }
    }

    void loadNodes();

    return () => {
      isCancelled = true;
    };
  }, [isApprovedUser]);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (disabled) return;

    if (!sourceId || !targetId || sourceId === targetId) {
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const isDirectional = relationshipType === 'crush';
      let finalSource = sourceId;
      let finalTarget = targetId;

      if (isDirectional) {
        // Crush is directional: A→B and B→A are separate. Check exact direction.
        const { data: existing } = await supabase
          .from('edges')
          .select('id')
          .eq('source_id', sourceId)
          .eq('target_id', targetId)
          .eq('relationship_type', relationshipType);

        if ((existing || []).length > 0) {
          setError(`This direction already has "${RELATIONSHIP_TYPE_LABELS[relationshipType]}".`);
          setLoading(false);
          return;
        }
      } else {
        // Other types are bidirectional: A-B and B-A are the same. Normalize and check either direction.
        [finalSource, finalTarget] = [sourceId, targetId].sort();
        const { data: existing } = await supabase
          .from('edges')
          .select('id')
          .or(`and(source_id.eq.${finalSource},target_id.eq.${finalTarget}),and(source_id.eq.${finalTarget},target_id.eq.${finalSource})`)
          .eq('relationship_type', relationshipType);

        if ((existing || []).length > 0) {
          setError(`This pair already has "${RELATIONSHIP_TYPE_LABELS[relationshipType]}". Pick a different type or edit the existing one.`);
          setLoading(false);
          return;
        }
      }

      const { error: insertError } = await supabase.from('edges').insert({
        source_id: finalSource,
        target_id: finalTarget,
        relationship_type: relationshipType,
        metadata: { status: relationshipStatus },
      });

      if (insertError) {
        throw insertError;
      }

      // Keep From/To selected so user can add another relationship for the same pair.
      // Only reset type/status.
      setRelationshipType('romantic');
      setRelationshipStatus('current');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to create edge';
      setError(message);
      console.error('AddEdgeForm error:', err);
    } finally {
      setLoading(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="flex flex-wrap items-center gap-2 rounded-lg bg-white/10 p-4 backdrop-blur"
    >
      <PersonSelect
        nodes={nodes}
        value={sourceId}
        onChange={setSourceId}
        placeholder="Person 1"
        disabled={disabled}
        excludeId={targetId}
      />
      <PersonSelect
        nodes={nodes}
        value={targetId}
        onChange={setTargetId}
        placeholder="Person 2"
        disabled={disabled}
        excludeId={sourceId}
      />

      <select
        value={relationshipType}
        onChange={(e) => setRelationshipType(e.target.value as RelationshipType)}
        disabled={disabled}
        className="rounded bg-white/20 px-3 py-2 text-sm text-white disabled:cursor-not-allowed disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-pink-500"
      >
        {(
          Object.entries(RELATIONSHIP_TYPE_LABELS) as [RelationshipType, string][]
        ).map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </select>

      <select
        value={relationshipStatus}
        onChange={(e) => setRelationshipStatus(e.target.value as RelationshipStatus)}
        disabled={disabled}
        className="rounded bg-white/20 px-3 py-2 text-sm text-white disabled:cursor-not-allowed disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-pink-500"
      >
        <option value="current">Current</option>
        <option value="ex">Ex</option>
        <option value="unclear">Unclear / complicated</option>
      </select>

      <button
        type="submit"
        disabled={disabled}
        className="rounded bg-pink-600 px-4 py-2 text-sm font-medium text-white hover:bg-pink-500 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {loading ? 'Connecting…' : 'Connect'}
      </button>

      {!authLoading && !isApprovedUser && (
        <p className="w-full text-xs text-yellow-200">
          Sign in and be approved to connect nodes.
        </p>
      )}

      <p className="w-full text-xs text-white/60">
        You can add multiple relationships between the same two people (e.g. ex-situationship + current friends).
      </p>

      {error && <p className="w-full text-xs text-red-300">{error}</p>}
    </form>
  );
}


