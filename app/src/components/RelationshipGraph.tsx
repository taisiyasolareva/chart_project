'use client';

import { forwardRef, useMemo, useRef, useImperativeHandle, useState } from 'react';
import dynamic from 'next/dynamic';
import * as THREE from 'three';
import SpriteText from 'three-spritetext';
import type { GraphNode, GraphEdge } from '@/types/graph';
import { RELATIONSHIP_TYPE_LABELS } from '@/types/graph';

// `react-force-graph-3d` must be loaded dynamically with SSR disabled,
// otherwise it will try to access browser-only globals on the server.
const ForceGraph3D = dynamic(() => import('react-force-graph-3d'), {
  ssr: false,
});

interface RelationshipGraphProps {
  nodes: GraphNode[];
  links: GraphEdge[];
  searchQuery?: string;
  onNodeClick?: (node: GraphNode) => void;
  onLinkClick?: (link: GraphEdge) => void;
}

// Pure presentational component responsible for rendering the 3D graph.
// It assumes that `nodes` and `links` are already in the correct shape,
// and leaves data fetching / subscriptions to higher-level hooks.
export const RelationshipGraph = forwardRef<
  {
    zoomToFit: (ms?: number, padding?: number, nodeFilter?: (n: any) => boolean) => void;
    zoomToResults: (searchStr: string) => void;
  },
  RelationshipGraphProps
>(function RelationshipGraph(
  { nodes, links, searchQuery = '', onNodeClick, onLinkClick },
  ref
) {
  const graphRef = useRef<any>(null);
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [hoveredLinkId, setHoveredLinkId] = useState<string | null>(null);
  useImperativeHandle(ref, () => ({
    zoomToFit: (ms = 0, padding = 50, nodeFilter?: (n: any) => boolean) => {
      graphRef.current?.zoomToFit?.(ms, padding, nodeFilter);
    },
    zoomToResults: (searchStr: string) => {
      const g = graphRef.current;
      if (!g?.cameraPosition) return;
      const q = (searchStr || '').trim().toLowerCase();
      if (!q) return;
      const matching = graphData.nodes.filter(
        (n) => (n.label ?? '').toLowerCase().includes(q)
      );
      if (matching.length === 0) return;
      const xs = matching.map((n) => (n as any).x ?? 0);
      const ys = matching.map((n) => (n as any).y ?? 0);
      const zs = matching.map((n) => (n as any).z ?? 0);
      const minX = Math.min(...xs);
      const maxX = Math.max(...xs);
      const minY = Math.min(...ys);
      const maxY = Math.max(...ys);
      const minZ = Math.min(...zs);
      const maxZ = Math.max(...zs);
      const center = {
        x: (minX + maxX) / 2,
        y: (minY + maxY) / 2,
        z: (minZ + maxZ) / 2,
      };
      const rawMax = Math.max(maxX - minX, maxY - minY, maxZ - minZ, 1);
      const maxDim = Math.max(rawMax, 30);
      const dist = maxDim * 2.5;
      const dirNorm = 1 / Math.sqrt(3);
      const newPos = {
        x: center.x + dirNorm * dist,
        y: center.y + dirNorm * dist,
        z: center.z + dirNorm * dist,
      };
      g.cameraPosition(newPos, center, 300);
    },
  }));

  // The graph library expects `id` on nodes and `source`/`target` on links.
  // Memoize so graphData reference stays stable when only searchQuery changes,
  // preventing the force simulation from re-initializing and shifting node positions.
  const graphData = useMemo(
    () => ({
      nodes: nodes.map((n) => ({ ...n, id: n.id })),
      links: links.map((l) => ({
        ...l,
        source: l.source,
        target: l.target,
      })),
    }),
    [nodes, links]
  );

  // Curve only when multiple relationships between same pair (e.g. friends + romantic, or mutual crush).
  // Original + _rev links count as one relationship; each gets same curvature so they overlap (straight).
  const linkCurvatureFn = useMemo(() => {
    const pairToRelIds = new Map<string, string[]>();
    for (const l of links) {
      const a = String(l.source ?? (l as any).source_id);
      const b = String(l.target ?? (l as any).target_id);
      const key = [a, b].sort().join('|');
      const relId = String(l.id).endsWith('_rev') ? String(l.id).slice(0, -4) : l.id;
      const arr = pairToRelIds.get(key) ?? [];
      if (!arr.includes(relId)) arr.push(relId);
      pairToRelIds.set(key, arr);
    }
    const pairToRelOffset = new Map<string, Map<string, number>>();
    for (const [key, relIds] of pairToRelIds) {
      const m = new Map<string, number>();
      if (relIds.length > 1) {
        relIds.forEach((rid, i) => {
          m.set(rid, (i - (relIds.length - 1) / 2) * 0.3);
        });
      }
      pairToRelOffset.set(key, m);
    }
    return (link: any) => {
      const a = typeof link.source === 'object' ? link.source?.id : link.source;
      const b = typeof link.target === 'object' ? link.target?.id : link.target;
      const key = [String(a), String(b)].sort().join('|');
      const relId = String(link.id).endsWith('_rev') ? String(link.id).slice(0, -4) : link.id;
      const offsets = pairToRelOffset.get(key);
      if (!offsets) return 0;
      return offsets.get(relId) ?? 0;
    };
  }, [links]);

  // Compute a human-readable label for a link based on its relationship type
  // and optional status stored in metadata.
  function getLinkLabel(link: GraphEdge & { metadata?: { status?: string } }) {
    const type = link.relationship_type;
    const status = link.metadata?.status;
    const baseLabel = (type && RELATIONSHIP_TYPE_LABELS[type as keyof typeof RELATIONSHIP_TYPE_LABELS]) || type || '';

    if (!baseLabel) return '';

    if (status === 'ex') {
      // "Ex romantic relationship", "Ex situationship", etc.
      return `Ex ${baseLabel.toLowerCase()}`;
    }

    if (status === 'unclear') {
      return `${baseLabel} (unclear)`;
    }

    // Default: current or unspecified status
    return baseLabel;
  }

  const q = searchQuery.trim().toLowerCase();
  const matchesSearch = (node: { label?: string }) =>
    !q || (node.label ?? '').toLowerCase().includes(q);

  return (
    <div className="h-screen w-full">
      <ForceGraph3D
        // Expose the underlying graph instance via ref for future tweaks
        // (e.g., focusing a node, adjusting camera, etc.).
        ref={graphRef}
        graphData={graphData}
        // Render the default node sphere plus a small always-visible label.
        // The graph library passes a generic node object here; we keep the
        // parameter loosely typed to avoid fighting its internal typings.
        nodeThreeObject={(node: any) => {
          const group = new THREE.Group();

          // Approximate the default sphere look. Compute color here (not via nodeColor)
          // so custom 3D objects update when search changes.
          const radius = 4;
          const sphereGeom = new THREE.SphereGeometry(radius, 16, 16);
          const baseColor = (node as any).__color || node.color || '#6ea0b5';
          const colorBase =
            !q ? baseColor : matchesSearch(node) ? '#ec4899' : '#3a3a45';
          const isHovered = hoveredNodeId === node.id;
          const color = isHovered ? '#f9a8d4' : colorBase;
          const sphereMat = new THREE.MeshBasicMaterial({ color });
          const sphere = new THREE.Mesh(sphereGeom, sphereMat);
          group.add(sphere);

          // Label sprite positioned just above the node. We keep it subtle
          // so the graph doesn't feel crowded.
          const label = node.label ?? '';
          if (label) {
            const sprite = new SpriteText(label);
            sprite.color = '#ffffff';
            // No pill background by default; this keeps labels light and
            // prevents large overlapping boxes.
            sprite.backgroundColor = 'transparent';
            sprite.padding = 0;
            sprite.borderRadius = 0;
            // Use a generic system font to stay close to the tooltip font.
            sprite.fontFace = 'system-ui, -apple-system, BlinkMacSystemFont, sans-serif';
            sprite.textHeight = 2.2; // smaller so many labels can coexist
            // Slightly above the node so spheres remain visible.
            sprite.position.set(0, radius * 1.6, 0);
            group.add(sprite);
          }

          return group;
        }}
        nodeLabel="label"
        nodeColor={(node: any) => {
          const base = (node as any).__color || node.color || '#6ea0b5';
          if (!q) return base;
          if (!matchesSearch(node)) return '#3a3a45';
          return '#ec4899'; // bright pink (same as buttons)
        }}
        linkCurvature={linkCurvatureFn}
        linkLabel={getLinkLabel as any}
        linkColor={(link: any) => {
          const lore = (link?.metadata as { lore?: string })?.lore;
          return lore?.trim() ? '#e879a9' : '#666'; // stronger pink when lore exists
        }}
        onNodeClick={(n) => onNodeClick?.(n as GraphNode)}
        onLinkClick={(l) => onLinkClick?.(l as GraphEdge)}
        onNodeHover={(n) => setHoveredNodeId((n as any)?.id ?? null)}
        onLinkHover={(l) => setHoveredLinkId((l as any)?.id ?? null)}
        linkWidth={(link: any) => {
          const lore = (link?.metadata as { lore?: string })?.lore;
          const hasLore = !!lore?.trim();
          if (link.id === hoveredLinkId) return 2;
          return hasLore ? 1 : 0;
        }}
        linkOpacity={0.2}
        linkDirectionalParticles={1}
        linkDirectionalParticleSpeed={(_d: any) => 0.003}
        linkDirectionalParticleOffset={(link: any) => {
          const id = String(link?.id ?? '');
          let h = 0;
          for (let i = 0; i < id.length; i++) h = (h << 5) - h + id.charCodeAt(i);
          return Math.abs(h % 1000) / 1000;
        }}
        backgroundColor="#0a0a0f"
      />
    </div>
  );
});

