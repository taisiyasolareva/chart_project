// Shared graph-related types for nodes and edges.
// These mirror the Supabase `nodes` and `edges` tables and
// also include shapes tailored for `react-force-graph-3d`.

export type NodeType = 'person';

// Raw node record as stored in the database
export interface Node {
  id: string;
  label: string;
  type: NodeType;
  metadata?: NodeMetadata;
  // ISO timestamp string from Supabase/Postgres
  created_at?: string;
}

export type RelationshipType =
  | 'romantic'
  | 'situationship'
  | 'friends'
  | 'acquaintances'
  | 'crush'
  | 'hookup'
  | 'family';

export const RELATIONSHIP_TYPE_LABELS: Record<RelationshipType, string> = {
  romantic: 'Romantic relationship',
  situationship: 'Situationship',
  friends: 'Friends',
  acquaintances: 'Acquaintances',
  crush: 'Crush',
  hookup: 'Hookup',
  family: 'Family',
};

export interface NodeMetadata {
  city?: string;
  lore?: string;
  [key: string]: unknown;
}

export type RelationshipStatus = 'current' | 'ex' | 'unclear';

// Shape for edge metadata; we store relationship status here for now so we
// don't have to change the database schema, but still get strong typing.
export interface EdgeMetadata {
  status?: RelationshipStatus;
  [key: string]: unknown;
}

// Raw edge record as stored in the database
export interface Edge {
  id: string;
  source_id: string;
  target_id: string;
  relationship_type: RelationshipType;
  // Flexible metadata for edge-specific details
  metadata?: EdgeMetadata;
  created_at?: string;
}

// Node shape expected by `react-force-graph-3d`
export interface GraphNode extends Node {
  // Positions are assigned and mutated by the graph library at runtime
  x?: number;
  y?: number;
  z?: number;
}

// Edge shape expected by `react-force-graph-3d`
export interface GraphEdge {
  id: string;
  // `source` and `target` should correspond to node IDs in the graph
  source: string;
  target: string;
  relationship_type?: RelationshipType;
  // We optionally pass metadata through so the graph can display status-based
  // labels (e.g. "Ex romantic relationship").
  metadata?: EdgeMetadata;
}

