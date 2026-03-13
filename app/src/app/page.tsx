'use client';

import { useRef, useState, useCallback, useEffect } from 'react';
import { useGraphData } from '@/hooks/useGraphData';
import { RelationshipGraph } from '@/components/RelationshipGraph';
import { AddNodeForm } from '@/components/AddNodeForm';
import { AddEdgeForm } from '@/components/AddEdgeForm';
import { SearchBar } from '@/components/SearchBar';
import { NodeDetailPanel } from '@/components/NodeDetailPanel';
import { EdgeDetailPanel } from '@/components/EdgeDetailPanel';
import type { GraphNode, GraphEdge } from '@/types/graph';

export default function Home() {
  const { nodes, links, loading, error } = useGraphData();
  const graphRef = useRef<any>(null);
  const [searchInput, setSearchInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  useEffect(() => {
    const id = setTimeout(() => setSearchQuery(searchInput), 300);
    return () => clearTimeout(id);
  }, [searchInput]);
  const [selectedNode, setSelectedNode] = useState<GraphNode | null>(null);
  const [selectedLink, setSelectedLink] = useState<GraphEdge | null>(null);

  const q = searchQuery.trim().toLowerCase();
  const matchesSearch = useCallback(
    (node: { label?: string }) => !q || (node.label ?? '').toLowerCase().includes(q),
    [q]
  );
  const qInput = searchInput.trim().toLowerCase();
  const matchCount = nodes.filter(
    (n) => !qInput || (n.label ?? '').toLowerCase().includes(qInput)
  ).length;

  const handleZoomToResults = useCallback(() => {
    requestAnimationFrame(() => {
      setTimeout(() => graphRef.current?.zoomToResults?.(searchInput), 50);
    });
  }, [searchInput]);

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center bg-[#0a0a0f] text-white">
        Loading...
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex h-screen items-center justify-center bg-[#0a0a0f] text-red-400">
        Error: {error}
      </div>
    );
  }

  return (
    <div className="relative h-screen w-full">
      <RelationshipGraph
        ref={graphRef}
        nodes={nodes}
        links={links}
        searchQuery={searchQuery}
        onNodeClick={setSelectedNode}
        onLinkClick={setSelectedLink}
      />
      <div className="absolute left-4 top-20 z-10">
        <SearchBar
          value={searchInput}
          onChange={setSearchInput}
          onClear={() => setSearchInput('')}
          matchCount={matchCount}
          onZoomToResults={handleZoomToResults}
        />
        <p className="mt-1 text-xs text-white/60">
          Click a person or relationship to see details.
        </p>
      </div>
      <div className="absolute bottom-4 left-4 right-4 flex flex-col gap-2">
        <AddNodeForm />
        <AddEdgeForm />
      </div>
      {selectedNode && (
        <NodeDetailPanel
          node={selectedNode}
          onClose={() => setSelectedNode(null)}
          onUpdated={() => {}}
        />
      )}
      {selectedLink && (
        <EdgeDetailPanel
          edge={selectedLink}
          nodes={nodes}
          onClose={() => setSelectedLink(null)}
          onUpdated={() => {}}
        />
      )}
    </div>
  );
}