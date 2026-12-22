// SPDX-License-Identifier: MIT
/**
 * A public demo's setup, read from the database once and answered from memory
 * for every visitor after that.
 *
 * Setup (the schema, manifests, pages, roles) is large, read by every request,
 * locked (`allowed.ts`) and the same in every copy of a template. So a SELECT
 * over nothing but setup tables has one answer, whoever asks.
 *
 *  - A visitor whose own work wrote one of these tables all the same reads
 *    that table from their database from then on: never a stale answer, and
 *    never theirs to anybody else. It is said in the log, as it should not
 *    happen.
 *  - What is kept is frozen all the way down. Code that changed a stored
 *    document in place would change it for everybody: here it throws.
 */
import type { CompiledQuery, QueryResult } from 'kysely';

import type { Visitor } from './context.js';

/** The store's tables that hold setup alone. A table that also holds what people do is not one. */
export const SETUP_TABLES: ReadonlySet<string> = new Set([
  'adminium_app_outboxes',
  'adminium_app_tables',
  'adminium_connections',
  'adminium_manifest_attachments',
  'adminium_manifests',
  'adminium_pages',
  'adminium_payable_profiles',
  'adminium_public_api_state',
  'adminium_public_endpoints',
  'adminium_public_scopes',
  'adminium_role_permissions',
  'adminium_roles',
  'adminium_schema_overrides',
  'adminium_schema_snapshots',
]);

/** Answers kept at most: the questions setup is asked are few, and the same ones over and over. */
const MAX_KEPT = 5_000;

const TABLE = /"(adminium_[a-z0-9_]+)"/g;
/** A read whose answer is the tables' alone: nothing locked, no clock, no chance, no other catalogue. */
const PLAIN_READ = /^\s*select\b(?!.*\b(?:for\s+(?:no\s+key\s+)?(?:update|share)|now\(|current_|clock_timestamp|random\(|nextval|pg_|information_schema))/is;

function tablesIn(sql: string): string[] {
  return [...new Set([...sql.matchAll(TABLE)].map((found) => found[1] as string))];
}

function frozen<T>(value: T): T {
  if (typeof value !== 'object' || value === null || Object.isFrozen(value) || ArrayBuffer.isView(value) || value instanceof Date) return value;
  Object.freeze(value);
  for (const inner of Object.values(value)) frozen(inner);
  return value;
}

export interface SetupReads {
  /** `query` answered from memory when it asks setup alone, else by `ask`. */
  read<R>(who: Visitor | null, query: CompiledQuery, ask: () => Promise<QueryResult<R>>): Promise<QueryResult<R>>;
}

export function createSetupReads(opts: { tables?: ReadonlySet<string>; onOwnSetup?: ((table: string) => void) | undefined } = {}): SetupReads {
  const tables = opts.tables ?? SETUP_TABLES;
  const kept = new Map<string, Promise<QueryResult<unknown>>>();
  /** What each statement is, by its text: null for one that has nothing to do with setup. */
  const kinds = new Map<string, { reads: string[] } | { writes: string[] } | null>();
  /** The setup tables a visitor's own work wrote. */
  const own = new WeakMap<Visitor, Set<string>>();

  function kindOf(sql: string): { reads: string[] } | { writes: string[] } | null {
    const known = kinds.get(sql);
    if (known !== undefined) return known;
    const named = tablesIn(sql);
    const setup = named.filter((name) => tables.has(name));
    let kind: { reads: string[] } | { writes: string[] } | null = null;
    if (PLAIN_READ.test(sql)) kind = setup.length > 0 && setup.length === named.length ? { reads: setup } : null;
    else if (setup.length > 0 && !/^\s*select\b/i.test(sql)) {
      // The table a statement writes comes first; behind a `with`, any of them may be it.
      const target = /^\s*(?:insert\s+into|update|delete\s+from|merge\s+into|truncate(?:\s+table)?|alter\s+table|drop\s+table)\s+"([^"]+)"/i.exec(sql)?.[1];
      const written = target === undefined ? setup : setup.filter((name) => name === target);
      if (written.length > 0) kind = { writes: written };
    }
    if (kinds.size >= MAX_KEPT) kinds.clear();
    kinds.set(sql, kind);
    return kind;
  }

  return {
    async read<R>(who: Visitor | null, query: CompiledQuery, ask: () => Promise<QueryResult<R>>): Promise<QueryResult<R>> {
      const kind = kindOf(query.sql);
      if (kind === null) return ask();
      if ('writes' in kind) {
        if (who !== null) {
          const mine = own.get(who) ?? new Set<string>();
          own.set(who, mine);
          for (const table of kind.writes) {
            mine.add(table);
            opts.onOwnSetup?.(table);
          }
        }
        return ask();
      }
      const mine = who === null ? undefined : own.get(who);
      if (mine !== undefined && kind.reads.some((table) => mine.has(table))) return ask();

      const key = JSON.stringify([query.sql, query.parameters]);
      const known = kept.get(key);
      if (known !== undefined) {
        // Asked on a connection of somebody whose copy went meanwhile: their failure is not this reader's.
        const answer = await known.catch(() => null);
        return answer === null ? ask() : (answer as QueryResult<R>);
      }
      const asking = ask().then((answer) => frozen(answer));
      if (kept.size >= MAX_KEPT) kept.delete(kept.keys().next().value as string);
      kept.set(key, asking);
      asking.catch(() => {
        if (kept.get(key) === asking) kept.delete(key);
      });
      return asking;
    },
  };
}
