# Relationship Chart — Implementation Guide

Interactive 3D relationship graph built with Next.js, Supabase, and react-force-graph-3d.

---

## Overview

| Component | Tech |
|-----------|------|
| Frontend | Next.js 14 (App Router) |
| 3D Visualization | react-force-graph-3d |
| Database | Supabase (PostgreSQL) |
| Hosting | Vercel |

---

## Phase 1: Project Setup

### Step 1.1 — Create Next.js project

```bash
npx create-next-app@latest relationship-chart --typescript --tailwind --eslint --app --src-dir
cd relationship-chart
```

When prompted:
- Use TypeScript: Yes
- ESLint: Yes
- Tailwind CSS: Yes
- `src/` directory: Yes
- App Router: Yes
- Import alias: `@/*`

### Step 1.2 — Install dependencies

```bash
npm install react-force-graph-3d three @types/three
npm install @supabase/supabase-js
```

### Step 1.3 — Create Supabase project

1. Go to [supabase.com](https://supabase.com) → Sign up / Log in
2. **New Project** → Name: `relationship-chart`
3. Set a database password (save it)
4. Choose a region close to you
5. Wait for project to provision

### Step 1.4 — Get Supabase credentials

1. In Supabase dashboard: **Project Settings** → **API**
2. Copy:
   - **Project URL** (e.g. `https://xxxxx.supabase.co`)
   - **anon public** key (safe for frontend)

---

## Phase 2: Database Schema

### Step 2.1 — Create tables in Supabase

In Supabase: **SQL Editor** → New query → run:

```sql
-- Nodes (people). For now, the UI only creates person nodes.
CREATE TABLE nodes (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  label TEXT NOT NULL,
  type TEXT DEFAULT 'person',  -- we use 'person' everywhere in the app
  metadata JSONB DEFAULT '{}', -- extra info (birthday, notes, etc.)
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Edges (relationships between people)
-- `relationship_type` is a short machine-friendly string like:
--   'romantic' | 'situationship' | 'friends' | 'crush' | 'hookup' | 'family'
-- `metadata` holds extra info, including a `status` field:
--   'current' | 'ex' | 'unclear'
CREATE TABLE edges (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  source_id UUID NOT NULL REFERENCES nodes(id) ON DELETE CASCADE,
  target_id UUID NOT NULL REFERENCES nodes(id) ON DELETE CASCADE,
  relationship_type TEXT NOT NULL,
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(source_id, target_id, relationship_type)
);

-- Enable Row Level Security (RLS)
ALTER TABLE nodes ENABLE ROW LEVEL SECURITY;
ALTER TABLE edges ENABLE ROW LEVEL SECURITY;

-- Allow public read
CREATE POLICY "Public read nodes" ON nodes FOR SELECT USING (true);
CREATE POLICY "Public read edges" ON edges FOR SELECT USING (true);

-- Allow public insert (anyone can add) — consider adding auth later
CREATE POLICY "Public insert nodes" ON nodes FOR INSERT WITH CHECK (true);
CREATE POLICY "Public insert edges" ON edges FOR INSERT WITH CHECK (true);

-- Optional: allow public update/delete for simplicity (or restrict later)
CREATE POLICY "Public update nodes" ON nodes FOR UPDATE USING (true);
CREATE POLICY "Public update edges" ON edges FOR UPDATE USING (true);
CREATE POLICY "Public delete nodes" ON nodes FOR DELETE USING (true);
CREATE POLICY "Public delete edges" ON edges FOR DELETE USING (true);

-- Indexes for performance
CREATE INDEX idx_edges_source ON edges(source_id);
CREATE INDEX idx_edges_target ON edges(target_id);
```

### Step 2.2 — Seed sample data (optional)

```sql
INSERT INTO nodes (label, type) VALUES
  ('Person A', 'person'),
  ('Person B', 'person'),
  ('Person C', 'person'),
  ('Person D', 'person'),
  ('Person E', 'person');

-- Person A and Person E dated in the past (ex romantic relationship)
INSERT INTO edges (source_id, target_id, relationship_type, metadata)
SELECT n1.id, n2.id, 'romantic', jsonb_build_object('status', 'ex')
FROM nodes n1, nodes n2
WHERE n1.label = 'Person A' AND n2.label = 'Person E';

-- Person B and Person F are currently in a situationship
INSERT INTO nodes (label, type) VALUES ('Person F', 'person');
INSERT INTO edges (source_id, target_id, relationship_type, metadata)
SELECT n1.id, n2.id, 'situationship', jsonb_build_object('status', 'current')
FROM nodes n1, nodes n2
WHERE n1.label = 'Person B' AND n2.label = 'Person F';
```

---

## Phase 3: Supabase Client

### Step 3.1 — Environment variables

Create `.env.local` in project root:

```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key-here
```

Add to `.gitignore` (usually already there):

```
.env.local
```

### Step 3.2 — Supabase client

Create `src/lib/supabase.ts`:

```typescript
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

export const supabase = createClient(supabaseUrl, supabaseAnonKey);
```

---

## Phase 4: Data Types & API

### Step 4.1 — Types

Create `src/types/graph.ts`:

```typescript
// For now, all nodes in the UI are people.
export type NodeType = 'person';

export interface Node {
  id: string;
  label: string;
  type: NodeType;
  metadata?: Record<string, unknown>;
  created_at?: string;
}

// Relationship type options stored in the database
export type RelationshipType =
  | 'romantic'
  | 'situationship'
  | 'friends'
  | 'crush'
  | 'hookup'
  | 'family';

// High-level status of the relationship, stored in edge metadata
export type RelationshipStatus = 'current' | 'ex' | 'unclear';

export interface EdgeMetadata {
  status?: RelationshipStatus;
  [key: string]: unknown;
}

export interface Edge {
  id: string;
  source_id: string;
  target_id: string;
  relationship_type: RelationshipType;
  metadata?: EdgeMetadata;
  created_at?: string;
}

// Format for react-force-graph-3d
export interface GraphNode extends Node {
  x?: number;
  y?: number;
  z?: number;
}

export interface GraphEdge {
  id: string;
  source: string;
  target: string;
  relationship_type?: RelationshipType;
  // We optionally pass metadata through so we can show status-based labels
  metadata?: EdgeMetadata;
}
```

### Step 4.2 — Data fetching hook

Create `src/hooks/useGraphData.ts`:

```typescript
'use client';

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import type { Node, Edge, GraphNode, GraphEdge } from '@/types/graph';

export function useGraphData() {
  const [nodes, setNodes] = useState<GraphNode[]>([]);
  const [links, setLinks] = useState<GraphEdge[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function fetchData() {
      try {
        const { data: nodesData, error: nodesErr } = await supabase
          .from('nodes')
          .select('*');

        const { data: edgesData, error: edgesErr } = await supabase
          .from('edges')
          .select('*');

        if (nodesErr || edgesErr) throw nodesErr || edgesErr;

        const nodeList = (nodesData || []) as Node[];
        const edgeList = (edgesData || []) as Edge[];

        setNodes(nodeList.map((n) => ({ ...n })));
        setLinks(
          edgeList.map((e) => ({
            id: e.id,
            source: e.source_id,
            target: e.target_id,
            relationship_type: e.relationship_type,
          }))
        );
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load');
      } finally {
        setLoading(false);
      }
    }

    fetchData();

    // Real-time subscription
    const nodesSub = supabase
      .channel('nodes-changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'nodes' }, () => {
        fetchData();
      })
      .subscribe();

    const edgesSub = supabase
      .channel('edges-changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'edges' }, () => {
        fetchData();
      })
      .subscribe();

    return () => {
      nodesSub.unsubscribe();
      edgesSub.unsubscribe();
    };
  }, []);

  return { nodes, links, loading, error };
}
```

---

## Phase 5: 3D Graph Component

### Step 5.1 — Graph component

Create `src/components/RelationshipGraph.tsx`:

```typescript
'use client';

import { useRef } from 'react';
import dynamic from 'next/dynamic';
import type { GraphNode, GraphEdge } from '@/types/graph';

const ForceGraph3D = dynamic(() => import('react-force-graph-3d'), {
  ssr: false,
});

interface RelationshipGraphProps {
  nodes: GraphNode[];
  links: GraphEdge[];
}

export function RelationshipGraph({ nodes, links }: RelationshipGraphProps) {
  const graphRef = useRef<any>(null);

  // The graph library expects `id` on nodes and `source`/`target` on links.
  // We make sure those properties are present here without mutating inputs.
  const graphData = {
    nodes: nodes.map((n) => ({ ...n, id: n.id })),
    links: links.map((l) => ({
      ...l,
      source: l.source,
      target: l.target,
    })),
  };

  // Compute a human-readable label for a link based on its relationship type
  // and optional status stored in metadata.
  function getLinkLabel(link: GraphEdge & { metadata?: { status?: string } }) {
    const type = link.relationship_type;
    const status = link.metadata?.status;

    const typeLabels: Record<string, string> = {
      romantic: 'Romantic relationship',
      situationship: 'Situationship',
      friends: 'Friends',
      crush: 'Crush',
      hookup: 'Hookup',
      family: 'Family',
    };

    const baseLabel = (type && typeLabels[type]) || type || '';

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

  return (
    <div className="h-screen w-full">
      <ForceGraph3D
        ref={graphRef}
        graphData={graphData}
        nodeLabel="label"
        nodeAutoColorBy="type"
        linkLabel={getLinkLabel as any}
        linkDirectionalParticles={2}
        linkDirectionalParticleSpeed={(_d: any) => 0.005}
        backgroundColor="#0a0a0f"
      />
    </div>
  );
}
```

### Step 5.2 — Add node form component

Create `src/components/AddNodeForm.tsx`:

```typescript
'use client';

import { useState } from 'react';
import { supabase } from '@/lib/supabase';

export function AddNodeForm() {
  const [label, setLabel] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!label.trim()) return;
    setLoading(true);
    try {
      await supabase.from('nodes').insert({
        label: label.trim(),
        // For now we only support people as nodes in the UI.
        type: 'person',
      });
      setLabel('');
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex gap-2 rounded-lg bg-white/10 p-4">
      <input
        type="text"
        value={label}
        onChange={(e) => setLabel(e.target.value)}
        placeholder="Name"
        className="rounded bg-white/20 px-3 py-2 text-white placeholder-white/60"
      />
      <button
        type="submit"
        disabled={loading}
        className="rounded bg-pink-600 px-4 py-2 hover:bg-pink-500 disabled:opacity-50"
      >
        {loading ? 'Adding…' : 'Add'}
      </button>
    </form>
  );
}
```

### Step 5.3 — Add edge form component

Create `src/components/AddEdgeForm.tsx`:

```typescript
'use client';

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import type { Node, RelationshipType, RelationshipStatus } from '@/types/graph';

export function AddEdgeForm() {
  const [nodes, setNodes] = useState<Node[]>([]);
  const [sourceId, setSourceId] = useState('');
  const [targetId, setTargetId] = useState('');
  const [relationshipType, setRelationshipType] = useState<RelationshipType>('romantic');
  const [relationshipStatus, setRelationshipStatus] = useState<RelationshipStatus>('current');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    supabase.from('nodes').select('*').then(({ data }) => setNodes((data || []) as Node[]));
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!sourceId || !targetId || sourceId === targetId) return;
    setLoading(true);
    try {
      await supabase.from('edges').insert({
        source_id: sourceId,
        target_id: targetId,
        relationship_type: relationshipType,
        metadata: {
          status: relationshipStatus,
        },
      });
      setSourceId('');
      setTargetId('');
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-wrap gap-2 rounded-lg bg-white/10 p-4">
      <select
        value={sourceId}
        onChange={(e) => setSourceId(e.target.value)}
        className="rounded bg-white/20 px-3 py-2 text-white"
      >
        <option value="">From</option>
        {nodes.map((n) => (
          <option key={n.id} value={n.id}>
            {n.label}
          </option>
        ))}
      </select>
      <select
        value={targetId}
        onChange={(e) => setTargetId(e.target.value)}
        className="rounded bg-white/20 px-3 py-2 text-white"
      >
        <option value="">To</option>
        {nodes.map((n) => (
          <option key={n.id} value={n.id}>
            {n.label}
          </option>
        ))}
      </select>
      <select
        value={relationshipType}
        onChange={(e) => setRelationshipType(e.target.value as RelationshipType)}
        className="rounded bg-white/20 px-3 py-2 text-white"
      >
        <option value="romantic">Romantic relationship</option>
        <option value="situationship">Situationship</option>
        <option value="friends">Friends</option>
        <option value="crush">Crush</option>
        <option value="hookup">Hookup</option>
        <option value="family">Family</option>
      </select>
      <select
        value={relationshipStatus}
        onChange={(e) => setRelationshipStatus(e.target.value as RelationshipStatus)}
        className="rounded bg-white/20 px-3 py-2 text-white"
      >
        <option value="current">Current</option>
        <option value="ex">Ex</option>
        <option value="unclear">Unclear / complicated</option>
      </select>
      <button
        type="submit"
        disabled={loading}
        className="rounded bg-pink-600 px-4 py-2 hover:bg-pink-500 disabled:opacity-50"
      >
        {loading ? 'Connecting…' : 'Connect'}
      </button>
    </form>
  );
}
```

---

## Phase 6: Main Page

### Step 6.1 — Update `src/app/page.tsx`

```typescript
'use client';

import { useGraphData } from '@/hooks/useGraphData';
import { RelationshipGraph } from '@/components/RelationshipGraph';
import { AddNodeForm } from '@/components/AddNodeForm';
import { AddEdgeForm } from '@/components/AddEdgeForm';

export default function Home() {
  const { nodes, links, loading, error } = useGraphData();

  if (loading) return <div className="flex h-screen items-center justify-center bg-[#0a0a0f] text-white">Loading...</div>;
  if (error) return <div className="flex h-screen items-center justify-center bg-[#0a0a0f] text-red-400">Error: {error}</div>;

  return (
    <div className="relative h-screen w-full">
      <RelationshipGraph nodes={nodes} links={links} />
      <div className="absolute bottom-4 left-4 right-4 flex flex-col gap-2">
        <AddNodeForm />
        <AddEdgeForm />
      </div>
    </div>
  );
}
```

### Step 6.2 — Update `src/app/layout.tsx` (optional)

Ensure the layout doesn't add padding that breaks full-screen graph. Default Next.js layout is usually fine.

---

## Phase 7: Enable Realtime in Supabase

1. Supabase dashboard → **Database** → **Replication**
2. Enable replication for `nodes` and `edges` tables (required for real-time subscriptions)

---

## Phase 8: Deploy to Vercel

### Step 8.1 — Push to GitHub

```bash
git init
git add .
git commit -m "Initial relationship chart"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/relationship-chart.git
git push -u origin main
```

### Step 8.2 — Deploy

1. Go to [vercel.com](https://vercel.com) → **Import** your repo
2. Add environment variables:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
3. Deploy

---

## Phase 9: Security & Polish (Optional)

### Step 9.1 — Rate limiting

- Add rate limiting via Supabase Edge Functions or a middleware
- Or use Supabase's built-in rate limits on the free tier

### Step 9.2 — Moderation

- Add an `approved` column to nodes/edges
- Only show approved items; add an admin view to approve

### Step 9.3 — Auth (optional)

- Enable Supabase Auth for anonymous or email sign-in
- Restrict INSERT/UPDATE/DELETE to authenticated users

---

## File Structure

```
src/
├── app/
│   ├── layout.tsx
│   └── page.tsx
├── components/
│   ├── RelationshipGraph.tsx
│   ├── AddNodeForm.tsx
│   └── AddEdgeForm.tsx
├── hooks/
│   └── useGraphData.ts
├── lib/
│   └── supabase.ts
└── types/
    └── graph.ts
```

---

## Checklist

- [ ] Create Next.js project
- [ ] Install dependencies
- [ ] Create Supabase project
- [ ] Run SQL schema
- [ ] Add `.env.local` with Supabase credentials
- [ ] Create Supabase client
- [ ] Create types
- [ ] Create `useGraphData` hook
- [ ] Create `RelationshipGraph` component
- [ ] Create `AddNodeForm` and `AddEdgeForm`
- [ ] Update `page.tsx`
- [ ] Enable Realtime in Supabase
- [ ] Test locally
- [ ] Deploy to Vercel

---

## Troubleshooting

| Issue | Fix |
|-------|-----|
| Graph not rendering | Ensure `ForceGraph3D` is loaded with `dynamic(..., { ssr: false })` |
| Realtime not working | Enable replication for tables in Supabase |
| CORS errors | Supabase allows Vercel by default; check project URL |
| Nodes not showing | Verify `nodeLabel` and `nodeAutoColorBy` match your data shape |
