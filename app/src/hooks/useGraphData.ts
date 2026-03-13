'use client';

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import type { Node, Edge, GraphNode, GraphEdge } from '@/types/graph';

// Hook responsible for:
// - Fetching all nodes and edges from Supabase
// - Mapping them into graph-friendly shapes
// - Subscribing to realtime changes so the graph stays live
export function useGraphData() {
  const [nodes, setNodes] = useState<GraphNode[]>([]);
  const [links, setLinks] = useState<GraphEdge[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let isCancelled = false;

    async function fetchData() {
      // Prevent multiple concurrent loads from resetting to loading=true unnecessarily
      setLoading(true);
      setError(null);

      try {
        // Fetch nodes
        const { data: nodesData, error: nodesErr } = await supabase.from('nodes').select('*');

        // Fetch edges
        const { data: edgesData, error: edgesErr } = await supabase.from('edges').select('*');

        if (nodesErr || edgesErr) {
          // Surface Supabase/PostgREST error details instead of throwing a generic object
          const supabaseError = (nodesErr || edgesErr) as { message?: string; details?: string };
          console.error('useGraphData Supabase error:', supabaseError);
          const msg =
            supabaseError?.message ||
            supabaseError?.details ||
            'Failed to load graph data (permission or schema error)';
          setError(msg);
          return;
        }

        if (isCancelled) return;

        const nodeList = (nodesData || []) as Node[];
        const edgeList = (edgesData || []) as Edge[];

        // Map DB nodes directly into graph nodes. The force-graph lib
        // will attach x/y/z positions as needed.
        setNodes(nodeList.map((n) => ({ ...n })));

        // Map DB edges into the `GraphEdge` shape expected by the graph component.
        // For crush: one directional link. For others: add reverse so particles flow both ways.
        const linkList: GraphEdge[] = [];
        for (const e of edgeList) {
          const base = { relationship_type: e.relationship_type, metadata: e.metadata };
          linkList.push({ id: e.id, source: e.source_id, target: e.target_id, ...base });
          if (e.relationship_type !== 'crush') {
            linkList.push({ id: `${e.id}_rev`, source: e.target_id, target: e.source_id, ...base });
          }
        }
        setLinks(linkList);
      } catch (err) {
        if (isCancelled) return;
        const message = err instanceof Error ? err.message : 'Failed to load graph data';
        // Log full error for debugging (Supabase/Postgres error details)
        console.error('useGraphData error:', err);
        setError(message);
      } finally {
        if (isCancelled) return;
        setLoading(false);
      }
    }

    // Initial load
    fetchData();

    // Re-run `fetchData` on any change to nodes or edges
    const nodesSub = supabase
      .channel('nodes-changes')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'nodes' },
        () => {
          // Fire-and-forget; state updates are handled inside `fetchData`
          void fetchData();
        },
      )
      .subscribe();

    const edgesSub = supabase
      .channel('edges-changes')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'edges' },
        () => {
          void fetchData();
        },
      )
      .subscribe();

    // Cleanup: avoid setting state on unmounted component and unsubscribe channels
    return () => {
      isCancelled = true;
      nodesSub.unsubscribe();
      edgesSub.unsubscribe();
    };
  }, []);

  return { nodes, links, loading, error };
}

