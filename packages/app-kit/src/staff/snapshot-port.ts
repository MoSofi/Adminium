// SPDX-License-Identifier: MIT
/**
 * What an app's snapshot loader needs from a backend: three methods, no more.
 *
 * Two transports drive the same mapping: a key-based public client (a
 * standalone build), which satisfies this structurally, and `sessionPort()`,
 * which reads `/api/v1/*` with the signed-in person's session (a build served
 * by Adminium at its own origin, where there is no key at all).
 */
export interface SnapshotPort {
  config(): Promise<{
    side: string;
    timezone: string;
    /**
     * Who chose `timezone`: `operator`, `host` (the zone of the server running
     * Adminium, seeded and unconfirmed), or `fallback` (no zone configured, so
     * the transport substituted one). Null or absent is no claim.
     *
     * Optional so a public client still satisfies this port: only the session
     * transport sets it.
     */
    timezoneSource?: 'operator' | 'host' | 'fallback' | null;
    /** Null, not undefined, on the wire (a scope with no money needs no currency), as the public client has it. */
    currency: string | null;
    refs: Record<string, { limit?: number } | undefined>;
  }>;
  assertRefs(required: Record<string, readonly string[]>): Promise<void>;
  /**
   * `where` and `order` are the data API's own grammar, which a key-based
   * client accepts too: a read of only what a screen needs rather than the
   * whole history.
   */
  list<T>(ref: string, opts: ListOptions): Promise<{ data: T[]; total?: number | null }>;
}

export type ListCondition =
  | {
      column: string;
      op: 'eq' | 'neq' | 'gt' | 'gte' | 'lt' | 'lte' | 'in' | 'ilike' | 'is_null' | 'not_null';
      value?: unknown;
    }
  | { and: ListCondition[] }
  | { or: ListCondition[] };

export interface ListOptions {
  limit: number;
  offset: number;
  where?: ListCondition;
  /** `column.desc,column2.asc`, at most three keys. */
  order?: string;
  /**
   * Also count every row the `where` matches, not only the page. A count is a
   * second query on the server, so it is asked for, never sent by default.
   * `total` is null when the server gave none.
   */
  count?: boolean;
}
