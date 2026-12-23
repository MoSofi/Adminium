// SPDX-License-Identifier: MIT
/**
 * Undo-token pattern: mutations execute immediately; before-images are
 * captured in the same transaction; the reply carries a single-use
 * `undo_<ulid>` token; `POST /data/undo/:token` runs compensating writes.
 *
 * Memory + meta hybrid: the live token index is in-process (single-process
 * topologies) keyed by SHA-256 of the token; the full undo payload also
 * lands in the audit row (`changes.undo`) for tamper-evidence and
 * post-mortems. Tokens expire after 60 s.
 */

import { createHash, randomBytes } from 'node:crypto';

import { VisitorMap } from '../demo/per-visitor.js';
import type { Named } from '../ledgers/old-links.js';
import type { Row } from './mask.js';

export const UNDO_TTL_MS = 60_000;

export type UndoAction = 'create' | 'update' | 'delete';

/**
 * One relation's link set, before and after the write that changed it.
 *
 * Without this an undo is a HALF-undo: the parent's columns come back and the
 * replaced links stay replaced — in the one path a person reaches for after a
 * mistake. Keys are strings, because that is what a key travels as and what
 * the diff compares.
 */
export interface UndoLinks {
  relationId: string;
  before: string[];
  after: string[];
}

/**
 * The child rows one write touched, as they were.
 *
 * `added` carries KEYS (what to delete to undo an add) while `removed` carries
 * WHOLE ROWS (what to write back to undo a removal) — the two directions need
 * different things, and storing only keys for both would make a removal
 * unrecoverable the moment the row was gone.
 */
export interface UndoChildren {
  relationId: string;
  added: Row[];
  /** Each added row as the write left it: an undo takes it away only while it is still that row. */
  addedRows?: Row[];
  removed: Row[];
  /** `after` is the row as the write left it: an undo puts `before` back only over that. */
  changed: { key: Row; before: Row; after?: Row }[];
  /** Rows the write added below the rows it added here (an order line's options), by their own relation. */
  nested?: UndoChildren[];
}

export interface UndoEntry {
  auditId: string | null;
  /** Only the issuing user may undo. */
  userId: string;
  connectionId: string;
  /** Snapshot table id, e.g. `public.orders`. */
  tableId: string;
  action: UndoAction;
  pkColumns: string[];
  /** Row images before the mutation (empty for create). */
  before: Row[];
  /** Row images after the mutation (conflict detection + create deletion). */
  after: Row[];
  /** Update undo: the column set to compare + restore ([] = all columns). */
  changedColumns: string[];
  /**
   * Files trashed alongside this write.
   *
   * They are here rather than re-derived at undo time because once the row is
   * deleted there is nothing left to derive them FROM: the column values that
   * named them are gone, and the sidecar rows have already been trashed.
   */
  fileIds: string[];
  /** Link sets this write replaced, per relation. Empty for every other write. */
  links: UndoLinks[];
  /** Child rows this write added, changed or removed. Empty for every other. */
  children: UndoChildren[];
  /** Delete undo: the add-ons' rows that named the rows as they went, should their number be used before they are back. */
  named?: readonly Named[];
  /**
   * A status move taken back by the table's move marked `undo` the other way:
   * made as that move (judged, stamps emptied, announced), never restored as
   * history. Absent for every other change.
   */
  moveBack?: { column: string; from: string; to: string };
  expiresAt: number;
}

export interface IssuedUndo {
  token: string;
  entry: UndoEntry;
}

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export type UndoConsumeResult =
  | { status: 'ok'; entry: UndoEntry }
  | { status: 'expired' }
  | { status: 'unknown' };

export class UndoStore {
  /** A visitor's own in a public demo. */
  readonly #entries = new VisitorMap<string, UndoEntry>();
  readonly #now: () => number;

  constructor(now: () => number = Date.now) {
    this.#now = now;
  }

  issue(
    // `fileIds` is optional at the door and always present on the stored entry:
    // every caller that predates 37 trashes no files, and making them all say
    // `fileIds: []` would be noise at ten call sites to state a default.
    entry: Omit<UndoEntry, 'expiresAt' | 'fileIds' | 'links' | 'children'> & {
      fileIds?: string[];
      links?: UndoLinks[];
      children?: UndoChildren[];
    },
    ttlMs: number = UNDO_TTL_MS,
  ): IssuedUndo {
    this.#sweep();
    const token = `undo_${randomBytes(16).toString('hex')}`;
    const stored: UndoEntry = {
      ...entry,
      fileIds: entry.fileIds ?? [],
      links: entry.links ?? [],
      children: entry.children ?? [],
      expiresAt: this.#now() + ttlMs,
    };
    this.#entries.set(hashToken(token), stored);
    return { token, entry: stored };
  }

  /**
   * What a token holds, without spending it, so the route can judge who is
   * asking first: a token refused to a stranger, or to somebody who has lost
   * the permission, is still there for the person who made the change. Only an
   * expired token goes (it answers 410 once).
   */
  peek(token: string): UndoConsumeResult {
    const key = hashToken(token);
    const entry = this.#entries.get(key);
    if (entry === undefined) return { status: 'unknown' };
    if (entry.expiresAt < this.#now()) {
      this.#entries.delete(key);
      return { status: 'expired' };
    }
    return { status: 'ok', entry };
  }

  /**
   * Spends the token, only while it still holds the entry `peek` gave. One
   * synchronous check and delete: of two undos that both passed their checks,
   * the first to get here goes ahead and the other is told the token is used.
   */
  take(token: string, entry: UndoEntry): boolean {
    const key = hashToken(token);
    if (this.#entries.get(key) !== entry) return false;
    this.#entries.delete(key);
    return true;
  }

  /**
   * Gives a spent token back: its undo wrote nothing (the database gave the
   * write up), so the person may try again. For the rest of its window only,
   * as what waits for that window goes ahead when it closes.
   */
  giveBack(token: string, entry: UndoEntry): void {
    const key = hashToken(token);
    if (!this.#entries.has(key)) this.#entries.set(key, entry);
  }

  /** Single-use: `peek` and `take` at once, for a caller with nothing to judge in between. */
  consume(token: string): UndoConsumeResult {
    const result = this.peek(token);
    if (result.status === 'ok') this.take(token, result.entry);
    return result;
  }

  /** Expired entries linger briefly so `consume` can answer 410 instead of 404. */
  static readonly SWEEP_GRACE_MS = 10 * 60_000;

  #sweep(): void {
    const cutoff = this.#now() - UndoStore.SWEEP_GRACE_MS;
    for (const [key, entry] of this.#entries) {
      if (entry.expiresAt < cutoff) this.#entries.delete(key);
    }
  }

  get size(): number {
    return this.#entries.size;
  }
}

/**
 * Value-normalizing row comparison for the unchanged-since-mutation
 * check. Dates round-trip as ISO strings; bigints as strings.
 */
function normalize(value: unknown): unknown {
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'bigint') return value.toString();
  return value;
}

export function rowsEqual(a: Row, b: Row, columns: string[]): boolean {
  return columns.every((column) => {
    const va = normalize(a[column]);
    const vb = normalize(b[column]);
    return JSON.stringify(va) === JSON.stringify(vb);
  });
}
