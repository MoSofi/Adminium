// SPDX-License-Identifier: MIT
/**
 * WHAT THE SITE DOOR KEEPS: each answer it read through a site entry, for
 * {@link SITE_READ_MS}, so a crowd opening the same page reads the database
 * once. A write to the table, by any door, drops what was kept of it at once
 * (`crud/after-record-write.ts`); a write made around every door is seen
 * when the time is up. Only "live" answers are kept, at most
 * {@link SITE_READS_KEPT} of them, the oldest let go first.
 */

import { VisitorMap } from '../demo/per-visitor.js';

/** How long one answer is kept. */
export const SITE_READ_MS = 30_000;
/** The most answers kept at once, across every site. */
export const SITE_READS_KEPT = 500;

export function createSiteReadCache(opts: { now?: () => number } = {}) {
  const now = opts.now ?? Date.now;
  const kept = new VisitorMap<string, { at: number; table: string; generation: number; body: unknown }>();
  const generations = new VisitorMap<string, number>();
  const tableKey = (connectionId: string, tableId: string): string => `${connectionId}\u0000${tableId}`;
  return {
    /** What is kept for this question of this table, or undefined. */
    get(key: string, connectionId: string, tableId: string): unknown {
      const one = kept.get(key);
      const table = tableKey(connectionId, tableId);
      if (one === undefined || one.table !== table) return undefined;
      if (one.generation !== (generations.get(table) ?? 0) || now() - one.at >= SITE_READ_MS) {
        kept.delete(key);
        return undefined;
      }
      return one.body;
    },
    keep(key: string, connectionId: string, tableId: string, body: unknown): void {
      const table = tableKey(connectionId, tableId);
      kept.delete(key);
      kept.set(key, { at: now(), table, generation: generations.get(table) ?? 0, body });
      while (kept.size > SITE_READS_KEPT) kept.delete(kept.keys().next().value as string);
    },
    /** A table was written: nothing kept of it is answered again. */
    forget(connectionId: string, tableId: string): void {
      const table = tableKey(connectionId, tableId);
      generations.set(table, (generations.get(table) ?? 0) + 1);
    },
  };
}

export type SiteReadCache = ReturnType<typeof createSiteReadCache>;
