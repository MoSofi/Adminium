// SPDX-License-Identifier: MIT
/**
 * What a record page may offer on a document's row, from its table's states.
 *
 * A table with states (an invoice: draft → sent → void) locks its row once it
 * is in a locked state — every field but the state and the listed exceptions
 * — never deletes a numbered row or one in a no-delete state, and ties child
 * tables to it: a sent invoice's lines take no change, a payment only while
 * its invoice is sent. The server refuses all of it (409 `RECORD_LOCKED`,
 * `DELETE_REFUSED`, `STATE_MOVE_REFUSED`) and stays the authority; this is the
 * same fact drawn BEFORE the click, so a person is not offered an edit that
 * can only be refused.
 *
 * The facts come from the connection's schema reply, which carries each
 * table's `states`, the rows of other tables that lock it (`lockedBy`, which
 * would need another read and is left to the server), the parents it is
 * tied to (`stateParents`), and the columns rows of other tables keep while
 * they link to it (`linkLocks`: the hours of time an invoice line bills),
 * which the page reads with one more request per link.
 */
import { queryOptions } from '@tanstack/react-query';

import { api } from '../app/api.js';

export interface StatesRule {
  column: string;
  initial: string;
  /** The moves out of each state: a target, or one written with what it asks (only `to` and `planned` are read here). */
  moves?: Record<string, (string | { to: string; planned?: boolean })[]>;
  lock?: { when: string[]; except?: string[] };
  noDelete?: { when: 'numbered' | string[] };
  /** A write naming the state the row already holds is refused (a ticket let in once). */
  strict?: true | { show: string[] };
  /** Moves Adminium makes by itself once a moment of the row has passed. */
  timed?: { from: string; to: string; at: { column: string; time?: unknown; plus?: unknown; minus?: unknown; or?: unknown } }[];
}

export interface StateParentFact {
  /** The parent table's id. */
  table: string;
  key: string;
  /** This table's foreign key to the parent. */
  via: string;
  /** The parent's state column, and the states it is locked in. */
  column: string;
  lockedIn: string[];
  lock?: true;
  parentIn?: string[];
  /** The states a new child is added in, and those a child is changed or deleted in (each `parentIn` when not said apart). */
  createIn?: string[];
  changeIn?: string[];
  /** While the parent is in one of `when`, a locked child may still empty these columns. */
  release?: { when: string[]; columns: string[] };
}

/** Columns of this table a row of another keeps while it links here, unless its parent is in `releasedIn`. */
export interface LinkLockFact {
  table: string;
  via: string;
  key: string;
  columns: string[];
  parent: { table: string; key: string; via: string; column: string };
  releasedIn: string[];
}

/** One table's state facts, as the record page reads them. */
export interface TableStateFacts {
  id: string;
  name: string;
  states?: StatesRule | undefined;
  stateParents: StateParentFact[];
  linkLocks: LinkLockFact[];
  /** The columns numbered without gaps: a row with one of them set is "numbered". */
  gapless: string[];
}

type Row = Readonly<Record<string, unknown>>;

/** The row's state, or its first state when it names none. */
export function stateOf(table: Pick<TableStateFacts, 'states'>, row: Row): string | null {
  const states = table.states;
  if (states === undefined) return null;
  const value = row[states.column];
  return value === null || value === undefined || value === '' ? states.initial : String(value);
}

/**
 * The state the row is locked in, or null when it is not. A locked row's
 * fields are read-only but for the state itself and `lock.except`.
 */
export function lockedIn(table: Pick<TableStateFacts, 'states'>, row: Row): string | null {
  const state = stateOf(table, row);
  return state !== null && (table.states?.lock?.when ?? []).includes(state) ? state : null;
}

/**
 * Whether each field of the row is locked, or null when nothing is. `waited`:
 * the fields its document waits for, held back since the row was issued: an
 * empty one may be filled in.
 */
export function lockedFields(table: Pick<TableStateFacts, 'states'>, row: Row, waited: readonly string[] = []): ((column: string) => boolean) | null {
  const states = table.states;
  if (states === undefined || lockedIn(table, row) === null) return null;
  const open = new Set([states.column, ...(states.lock?.except ?? []), ...waited.filter((column) => row[column] === null || row[column] === undefined || row[column] === '')]);
  return (column) => !open.has(column);
}

/**
 * Whether the server would refuse to delete the row: numbered (a gapless
 * number is set, where the table never deletes a numbered row), in a
 * no-delete state, or locked.
 */
export function deleteRefused(table: TableStateFacts, row: Row): boolean {
  const states = table.states;
  if (states === undefined) return false;
  const when = states.noDelete?.when;
  const state = stateOf(table, row);
  const numbered = when === 'numbered' && table.gapless.some((column) => row[column] !== null && row[column] !== undefined);
  return numbered || (Array.isArray(when) && state !== null && when.includes(state)) || lockedIn(table, row) !== null;
}

/**
 * Whether a child row may change while its parent is in `parentState`: not
 * while a parent that locks its children is locked, and — for a table tied to
 * some of the parent's states (payments to a sent invoice) — only in those:
 * the states a new child is added in (`on: 'create'`), or those an existing
 * one is changed in.
 */
export function childWritable(parent: StateParentFact, parentState: string | null, on: 'create' | 'change' = 'change'): boolean {
  if (parent.lock === true && parentState !== null && parent.lockedIn.includes(parentState)) return false;
  const within = (on === 'create' ? parent.createIn : parent.changeIn) ?? parent.parentIn;
  if (within !== undefined && (parentState === null || !within.includes(parentState))) return false;
  return true;
}

/**
 * The columns a child closed by its parent's lock may still EMPTY while the
 * parent is in `parentState` (`release`), or null when the lock leaves it
 * nothing — or does not close it at all.
 */
export function releasedColumns(parent: StateParentFact, parentState: string | null): string[] | null {
  if (childWritable(parent, parentState) || (parent.changeIn ?? parent.parentIn) !== undefined) return null;
  const release = parent.release;
  return release !== undefined && parentState !== null && release.when.includes(parentState) ? release.columns : null;
}

/** How the page reads the rows linking to one: their parent keys, and a parent's state. */
export interface LinkReader {
  parentKeys: (lock: LinkLockFact, key: unknown) => Promise<unknown[]>;
  parentState: (lock: LinkLockFact, parentKey: unknown) => Promise<string | null>;
}

/**
 * The columns of `row` a row of another table keeps right now, as the server
 * judges them: linked from a row whose parent is in a state that does not
 * release the link — or has no parent, or none with a state.
 */
export async function linkKeptColumns(facts: Pick<TableStateFacts, 'linkLocks'>, row: Row, read: LinkReader): Promise<Set<string>> {
  const out = new Set<string>();
  for (const lock of facts.linkLocks) {
    const key = row[lock.key];
    if (key === null || key === undefined || lock.columns.every((column) => out.has(column))) continue;
    const parents = await read.parentKeys(lock, key);
    let kept = false;
    for (const parent of parents) {
      if (parent === null || parent === undefined) kept = true;
      else {
        const state = await read.parentState(lock, parent);
        kept = state === null || !lock.releasedIn.includes(state);
      }
      if (kept) break;
    }
    if (kept) for (const column of lock.columns) out.add(column);
  }
  return out;
}

interface SchemaTable {
  id: string;
  name: string;
  states?: StatesRule;
  stateParents?: StateParentFact[];
  linkLocks?: LinkLockFact[];
  columns: { name: string; sequence?: { gapless?: boolean } }[];
}

/**
 * The connection's tables that keep states or are tied to one, by id and by
 * name. Every other table is left out: nothing about it changes on the page.
 */
export function stateFactsQuery(connectionId: string) {
  return queryOptions({
    queryKey: ['record-locks', connectionId] as const,
    staleTime: 60_000,
    queryFn: async (): Promise<ReadonlyMap<string, TableStateFacts>> => {
      const reply = await api.get<{ model: { tables: SchemaTable[] } }>(`/api/v1/connections/${encodeURIComponent(connectionId)}/schema`);
      const out = new Map<string, TableStateFacts>();
      for (const table of reply.model.tables) {
        if (table.states === undefined && (table.stateParents ?? []).length === 0 && (table.linkLocks ?? []).length === 0) continue;
        const facts: TableStateFacts = {
          id: table.id,
          name: table.name,
          states: table.states,
          stateParents: table.stateParents ?? [],
          linkLocks: table.linkLocks ?? [],
          gapless: table.columns.filter((column) => column.sequence?.gapless === true).map((column) => column.name),
        };
        out.set(table.id, facts);
        out.set(table.name, facts);
      }
      return out;
    },
  });
}

/**
 * The move Adminium makes by itself from the row's state, and when, for the
 * line under the state ("Moves to expired on its own at 10:00"). The time is
 * given only when it is the row's own time column as it stands — no wall
 * time, shift or fallback, which the server works out on the venue's clock;
 * otherwise only that it moves. Null when no timed move leaves the state.
 */
export function timedMove(table: Pick<TableStateFacts, 'states'>, row: Row): { to: string; at: string | null } | null {
  const state = stateOf(table, row);
  const rule = (table.states?.timed ?? []).find((candidate) => candidate.from === state);
  if (rule === undefined) return null;
  const at = rule.at;
  const plain = at.time === undefined && at.plus === undefined && at.minus === undefined && at.or === undefined;
  const value = row[at.column];
  const instant = plain && (typeof value === 'string' || value instanceof Date) ? new Date(value) : null;
  return { to: rule.to, at: instant === null || Number.isNaN(instant.getTime()) ? null : instant.toISOString() };
}
