// SPDX-License-Identifier: MIT
/**
 * WHAT ONE LONG SAVE READS ONCE.
 *
 * A save of many rows asks the meta store the same few things for every row:
 * the stored schema and its rules, what is installed, whose a table is, the
 * connection's time zone. None of them is about the row, and none changes
 * because of it. Inside {@link withKeptReads} such a question
 * ({@link keptRead}) is answered from memory:
 *
 * - for {@link KEPT_READS_MS} at most: what another server changed (an
 *   install, an update, a schema read again, a rule) is seen within that
 *   second, however long the save runs;
 * - never past a write THIS process made to a table the answer was read from:
 *   the store's own query builder says so ({@link noticeWrites}). A write in a
 *   transaction is noticed as it is made, not as it is committed: a read
 *   between the two stands for the second above, like another server's;
 * - only in the save that asked. The next save asks anew, so nothing is ever
 *   older there than it was before.
 *
 * Outside such a save, and inside a transaction on the meta store, a kept
 * read is a plain read. Never keep what a save itself moves or is judged by
 * row for row: a counter, a consent, a payment on its way.
 */
import { AsyncLocalStorage } from 'node:async_hooks';

import type { KyselyPlugin, OperationNode, RootOperationNode } from 'kysely';

/** How long an answer is kept within one save. */
export const KEPT_READS_MS = 1_000;

interface Kept {
  at: number;
  /** What the writes stood at when it was asked. */
  writes: number;
  answer: Promise<unknown>;
}

/** The writes this process made to a store, counted by table; `all` counts those no table could be read from. */
interface Writes {
  all: number;
  of: Map<string, number>;
}

/** By the store's root handle: a transaction's own handle is another object, and is never answered from memory. */
const writesOf = new WeakMap<object, Writes>();
const saves = new AsyncLocalStorage<Map<object, Map<string, Kept>> | undefined>();

/** Runs `run` as one save: what it reads through {@link keptRead} is read at most once a second. Inside another, it is part of that one. */
export function withKeptReads<T>(run: () => T): T {
  return saves.getStore() === undefined ? saves.run(new Map(), run) : run();
}

/**
 * Runs `run` as if no save kept anything. For whoever builds what outlives the
 * save under a version (a schema's view, the installs' index): built from an
 * answer a moment old, it would stand for the newer version from then on.
 */
export function withPlainReads<T>(run: () => T): T {
  return saves.getStore() === undefined ? run() : saves.run(undefined, run);
}

/**
 * `read`, answered from memory within one save. `tables` are the tables the
 * answer is read from, `key` names the question (the function and what it was
 * asked). The answer is shared: a caller must not change it.
 */
export function keptRead<T>(meta: { db: object }, tables: readonly string[], key: string, read: () => Promise<T>): Promise<T> {
  const look = lookAt(meta, tables, key);
  if (look === undefined) return read();
  const { kept, writes, at, held } = look;
  if (held !== undefined) return held as Promise<T>;
  const answer = read();
  const entry: Kept = { at, writes, answer };
  kept.set(key, entry);
  // A read that failed is asked again by the next one.
  answer.catch(() => {
    if (kept.get(key) === entry) kept.delete(key);
  });
  return answer;
}

/** What this save was told already by a wider question ({@link keptRead}'s `key`), while that answer still stands; undefined where it never asked it. */
export function keptAnswer<T>(meta: { db: object }, tables: readonly string[], key: string): Promise<T> | undefined {
  return lookAt(meta, tables, key)?.held as Promise<T> | undefined;
}

function lookAt(meta: { db: object }, tables: readonly string[], key: string): { kept: Map<string, Kept>; writes: number; at: number; held: Promise<unknown> | undefined } | undefined {
  const save = saves.getStore();
  const written = save === undefined ? undefined : writesOf.get(meta.db);
  if (save === undefined || written === undefined) return undefined;
  let kept = save.get(meta.db);
  if (kept === undefined) save.set(meta.db, (kept = new Map()));
  let writes = written.all;
  for (const table of tables) writes += written.of.get(table) ?? 0;
  const at = Date.now();
  const held = kept.get(key);
  // A clock set back makes an answer look new for longer than it is: such an answer is not used.
  const stands = held !== undefined && held.writes === writes && at >= held.at && at - held.at < KEPT_READS_MS;
  return { kept, writes, at, held: stands ? held.answer : undefined };
}

/** The table a write names, `null` for a read, `'*'` when it cannot be told. */
function writtenTable(node: RootOperationNode): string | null {
  const nameOf = (one: OperationNode | undefined): string => {
    const inner = one?.kind === 'AliasNode' ? (one as unknown as { node: OperationNode }).node : one;
    const name = inner?.kind === 'TableNode' ? (inner as unknown as { table: { identifier: { name: string } } }).table.identifier.name : undefined;
    return name ?? '*';
  };
  switch (node.kind) {
    case 'SelectQueryNode':
      return null;
    case 'InsertQueryNode':
      return nameOf(node.into);
    case 'UpdateQueryNode':
      return nameOf(node.table);
    case 'DeleteQueryNode':
      return node.from.froms.length === 1 ? nameOf(node.from.froms[0]) : '*';
    case 'RawNode':
      return /^\s*select\b/i.test(node.sqlFragments[0] ?? '') ? null : '*';
    default:
      return '*';
  }
}

/**
 * The plugin that counts a store's writes by table, as they are sent and again
 * as they are answered: an answer read while the write ran is not kept past
 * it. {@link countWritesOf} ties the count to the store's handle.
 */
export function noticeWrites(): { plugin: KyselyPlugin; countWritesOf: (db: object) => void } {
  const writes: Writes = { all: 0, of: new Map() };
  const sent = new WeakMap<object, string>();
  const count = (table: string): void => {
    if (table === '*') writes.all += 1;
    else writes.of.set(table, (writes.of.get(table) ?? 0) + 1);
  };
  return {
    plugin: {
      transformQuery({ node, queryId }) {
        const table = writtenTable(node);
        if (table !== null) {
          count(table);
          sent.set(queryId, table);
        }
        return node;
      },
      transformResult({ result, queryId }) {
        const table = sent.get(queryId);
        if (table !== undefined) count(table);
        return Promise.resolve(result);
      },
    },
    countWritesOf: (db) => {
      writesOf.set(db, writes);
    },
  };
}
