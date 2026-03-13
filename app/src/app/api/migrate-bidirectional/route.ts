import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';

/**
 * One-time migration: normalize all non-crush edges so source_id < target_id.
 * Run once by visiting: http://localhost:3000/api/migrate-bidirectional
 */
export async function GET() {
  try {
    const { data: edges, error: fetchError } = await supabase
      .from('edges')
      .select('id, source_id, target_id, relationship_type');

    if (fetchError) {
      return NextResponse.json(
        { error: fetchError.message, details: fetchError },
        { status: 500 }
      );
    }

    const nonCrush = (edges || []).filter((e) => e.relationship_type !== 'crush');
    const toDelete: string[] = [];
    const toUpdate: { id: string; source_id: string; target_id: string }[] = [];

    for (const e of nonCrush) {
      const a = e.source_id;
      const b = e.target_id;
      if (a === b) continue;

      const [minId, maxId] = [a, b].sort();
      if (a > b) {
        // This edge has source > target. Check if normalized version exists.
        const dup = nonCrush.find(
          (x) =>
            x.id !== e.id &&
            x.relationship_type === e.relationship_type &&
            ((x.source_id === minId && x.target_id === maxId) ||
              (x.source_id === maxId && x.target_id === minId))
        );
        if (dup) {
          toDelete.push(e.id);
        } else {
          toUpdate.push({ id: e.id, source_id: minId, target_id: maxId });
        }
      }
    }

    const results: string[] = [];
    for (const id of toDelete) {
      const { error } = await supabase.from('edges').delete().eq('id', id);
      if (error) results.push(`Delete ${id}: ${error.message}`);
      else results.push(`Deleted duplicate ${id}`);
    }
    for (const { id, source_id, target_id } of toUpdate) {
      const { error } = await supabase
        .from('edges')
        .update({ source_id, target_id })
        .eq('id', id);
      if (error) results.push(`Update ${id}: ${error.message}`);
      else results.push(`Updated ${id} to (${source_id}, ${target_id})`);
    }

    return NextResponse.json({
      ok: true,
      total: nonCrush.length,
      deleted: toDelete.length,
      updated: toUpdate.length,
      details: results,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unknown error';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
