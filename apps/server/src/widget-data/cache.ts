// SPDX-License-Identifier: MIT
/**
 * In-memory widget-data result cache.
 *
 * Keyed on `sha256(descriptor + params + connection + role scope + locale)`
 * so two callers with different role sets (or unmask grants) never share
 * entries, and neither do two readers of different languages: an answer
 * carries column names and value labels resolved for its reader.
 * TTL defaults to 30 s (constructor-configurable; 04 specifies
 * `min(binding.refreshInterval ?? 60, 60)` — the binding's interval lives
 * client-side, so the server applies a flat conservative TTL for now).
 *
 * `invalidateTable(connectionId, tableId)` drops a table's entries. compose
 * builds ONE instance, hands it to the widget-data routes and decorates it as
 * `app.widgetDataCache`; every write path drops the written table through
 * `invalidateWidgetData` (crud/after-record-write.ts), and the import job
 * through its own dep. No cross-process cache by design (works identically
 * inside Electron).
 */

import { createHash } from 'node:crypto';
import { VisitorMap } from '../demo/per-visitor.js';

export const WIDGET_CACHE_TTL_MS = 30_000;
const MAX_ENTRIES = 500;

interface CacheEntry {
  value: unknown;
  expiresAt: number;
  /** `${connectionId}:${tableId}` of every table the answer read, for mutation invalidation. */
  tableKeys: string[];
}

export function cacheKeyOf(input: {
  descriptor: unknown;
  params: unknown;
  connectionId: string;
  roleScope: string;
  /** The reader's locale (`de_DE`); null when the labels are read in US English. */
  locale: string | null;
  /** The venue's day the answer was made on: "today" is another day after its midnight. */
  day?: string;
}): string {
  return createHash('sha256').update(JSON.stringify(input)).digest('hex');
}

export class WidgetDataCache {
  readonly #ttlMs: number;
  readonly #now: () => number;
  readonly #entries = new VisitorMap<string, CacheEntry>();
  /** When each table was last written through this process (`${connectionId}:${tableId}`), for the nightly Insights job. */
  readonly #written = new VisitorMap<string, number>();
  /** Since when {@link writtenSince} knows: a write before this process started is not known. */
  readonly startedAt: number;

  constructor(opts: { ttlMs?: number | undefined; now?: (() => number) | undefined } = {}) {
    this.#ttlMs = opts.ttlMs ?? WIDGET_CACHE_TTL_MS;
    this.#now = opts.now ?? Date.now;
    this.startedAt = this.#now();
  }

  /**
   * Whether the table was written through Adminium since `since`; null when
   * this process cannot say (it started after `since`). A write the
   * database's own application made is never seen here.
   */
  writtenSince(connectionId: string, tableId: string, since: number): boolean | null {
    if (since < this.startedAt) return null;
    return (this.#written.get(`${connectionId}:${tableId}`) ?? -1) >= since;
  }

  get(key: string): unknown | undefined {
    const entry = this.#entries.get(key);
    if (entry === undefined) return undefined;
    if (entry.expiresAt <= this.#now()) {
      this.#entries.delete(key);
      return undefined;
    }
    return entry.value;
  }

  /** `also`: more tables the answer read, whose writes drop it too (a limit's counts beside a list). */
  set(key: string, value: unknown, connectionId: string, tableId: string, also: readonly string[] = []): void {
    // FIFO eviction at the cap — Map iteration order is insertion order.
    if (!this.#entries.has(key) && this.#entries.size >= MAX_ENTRIES) {
      const oldest = this.#entries.keys().next().value;
      if (oldest !== undefined) this.#entries.delete(oldest);
    }
    this.#entries.set(key, {
      value,
      expiresAt: this.#now() + this.#ttlMs,
      tableKeys: [tableId, ...also].map((id) => `${connectionId}:${id}`),
    });
  }

  /** Drop every cached result over one table (CRUD mutation invalidation). */
  invalidateTable(connectionId: string, tableId: string): void {
    const tableKey = `${connectionId}:${tableId}`;
    this.#written.set(tableKey, this.#now());
    for (const [key, entry] of this.#entries) {
      if (entry.tableKeys.includes(tableKey)) this.#entries.delete(key);
    }
  }

  clear(): void {
    this.#entries.clear();
  }

  get size(): number {
    return this.#entries.size;
  }
}
