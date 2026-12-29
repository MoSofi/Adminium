// SPDX-License-Identifier: MIT
/**
 * The dashboard's own page of a record: which page shows its table, and the
 * record's address on it. It asks nothing of who reads it; whoever sends the
 * address to a person asks that first.
 */
import { pagesRepo, type MetaDb } from '@adminium/meta';

/** `config.source.table` of a page: which table it shows. */
function sourceTableOf(config: unknown): string | null {
  const source = (config as { source?: { table?: unknown } } | null)?.source;
  return typeof source?.table === 'string' && source.table.length > 0 ? source.table : null;
}

/** The record's id as its page takes it: the key, or the keys as JSON. */
export function recordIdOf(pk: Readonly<Record<string, unknown>>): string {
  const values = Object.values(pk);
  return values.length === 1 ? String(values[0]) : JSON.stringify(values);
}

/** The dashboard's page for a record (`/p/<slug>/r/<id>`), or null when no page shows its table. */
export async function recordPagePath(ctx: { meta: MetaDb; source: { connectionId: string; table: { id: string }; record: { pk: Readonly<Record<string, unknown>> } } | null }): Promise<string | null> {
  const source = ctx.source;
  if (source === null) return null;
  const page = (await pagesRepo(ctx.meta).listForConnection(source.connectionId)).find((row) => row.isEnabled && sourceTableOf(row.config) === source.table.id);
  return page === undefined ? null : `/p/${page.slug}/r/${encodeURIComponent(recordIdOf(source.record.pk))}`;
}
