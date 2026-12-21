// SPDX-License-Identifier: MIT
/**
 * `table.desk` — the word on an app's ticket table that makes it a help desk:
 * which of the app's tables are the desk's settings and lists, and which are
 * the kept tables only the desk door writes.
 *
 * Column names are fixed by `desk-shape.ts`, so the word stays small and an
 * app has one list to match. This file imports zod and that shape and NOTHING
 * else: the validator's sync copies `schema.ts`'s imports flat into every app,
 * so an import of `./desk/` here would break the sync in all of them. What it
 * needs of the manifest it is handed, as plain shapes.
 */
import { z } from 'zod';

import {
  DESK_COLUMNS,
  DESK_DECIDED,
  DESK_HELP_COLUMNS,
  DESK_HELP_KEYS,
  DESK_HELP_UNIQUE_SETS,
  DESK_HELP_WORDS,
  DESK_INITIAL,
  DESK_KEPT_KEYS,
  DESK_KIND_TYPES,
  DESK_MOVES,
  DESK_NEVER_PUBLIC,
  DESK_SETUP_COLUMNS,
  DESK_STATES,
  DESK_TABLE_KEYS,
  DESK_TICKET_COLUMNS,
  DESK_TICKET_WORDS,
  DESK_UNIQUE_COLUMNS,
  DESK_UNIQUE_SETS,
  DESK_WORDS,
  DESK_WORKLOAD,
  DESK_TICKET_WORKLOAD,
  type DeskColumnKind,
  type DeskHelpKey,
  type DeskKeptKey,
  type DeskSetupKey,
  type DeskTableKey,
} from './desk-shape.js';

const tableRef = z.string().regex(/^[a-z][a-z0-9_]*$/, 'a table ref');

/** How many person columns of its own an app may name. */
export const DESK_WORKLOAD_MAX = 40;

export const deskSchema = z
  .object({
    version: z.literal(1),
    /** Each of the desk's tables, by the short ref the manifest declares it under. */
    tables: z.object(Object.fromEntries(DESK_TABLE_KEYS.map((key) => [key, tableRef])) as Record<DeskTableKey, typeof tableRef>).strict(),
    /**
     * The app's other PERSON COLUMNS, beside the shape's own (`DESK_WORKLOAD`):
     * each a staff column, or a link to the agents, of any of its tables. No
     * generic figure groups, filters or counts by one while the desk's
     * per-person switch is off.
     */
    workload: z
      .array(z.object({ table: tableRef, column: z.string().min(1).max(128) }).strict())
      .max(DESK_WORKLOAD_MAX)
      .optional(),
    /**
     * The help centre's tables (`DESK_HELP_COLUMNS`): its articles, searched
     * word by word on the server, and the searches that found nothing,
     * counted there. Absent: the desk has no help centre to search.
     */
    help: z.object({ articles: tableRef, misses: tableRef }).strict().optional(),
  })
  .strict();
export type DeskRule = z.infer<typeof deskSchema>;

/**
 * The rights a role of an app with a desk may be given: what only some of its staff may do. `intake` is a key's
 * alone: it opens requests through the trusted door (`POST /api/v1/desk/…/requests`, a person signed in elsewhere,
 * or a guest who confirms by mail) and reads nothing.
 */
export const DESK_RIGHTS = ['assign', 'merge', 'release', 'macros', 'reports', 'settings', 'intake'] as const;
export type DeskRight = (typeof DESK_RIGHTS)[number];
/** A desk right as an app's role writes it. */
export const DESK_GRANT = /^desk:@:(assign|merge|release|macros|reports|settings|intake)$/;

export interface DeskIssue {
  path: (string | number)[];
  message: string;
}

interface ColumnLike {
  ref: string;
  type: string;
  enum?: readonly string[] | undefined;
  nullable?: boolean | undefined;
  unique?: true | undefined;
  references?: string | undefined;
  rules?: Readonly<Record<string, unknown>> | undefined;
}

interface TableLike {
  ref: string;
  columns: readonly ColumnLike[];
  unique?: readonly (readonly string[])[] | undefined;
  states?: unknown;
}

/** What the word's checks read of the rest of the manifest. */
export interface DeskContext {
  tables: readonly TableLike[];
  roles: readonly { key: string; permissions?: readonly string[] | undefined }[];
  publicAccess: readonly { table: string }[];
  automations: readonly { trigger?: unknown; graph?: unknown }[];
  /** The columns a formula reads (`formula.ts`), handed in so this file imports nothing more. */
  formulaColumns: (expr: never) => readonly string[];
}

const isDoc = (value: unknown): value is Readonly<Record<string, unknown>> => typeof value === 'object' && value !== null && !Array.isArray(value);
const sameSet = (a: readonly string[], b: readonly string[]): boolean => a.length === b.length && [...a].sort().join('\u0000') === [...b].sort().join('\u0000');

/** Every action of a rule's graph, wherever a branch keeps it. */
function actionsOf(value: unknown, out: Readonly<Record<string, unknown>>[] = []): Readonly<Record<string, unknown>>[] {
  if (Array.isArray(value)) for (const item of value) actionsOf(item, out);
  else if (isDoc(value)) {
    if (typeof value['kind'] === 'string' && value['kind'].startsWith('record.')) out.push(value);
    for (const item of Object.values(value)) actionsOf(item, out);
  }
  return out;
}

/** Everything in a `desk` word that the engine could not run, or that would let a write around the door. */
export function deskIssues(table: TableLike, rule: DeskRule, context: DeskContext, at: (...rest: (string | number)[]) => (string | number)[]): DeskIssue[] {
  const out: DeskIssue[] = [];
  const here = (...rest: (string | number)[]) => at('desk', ...rest);
  const byRef = new Map(context.tables.map((one) => [one.ref, one]));
  const refOf = (key: DeskTableKey): string => rule.tables[key];

  const columnsHold = (of: TableLike, wanted: Readonly<Record<string, DeskColumnKind>>, path: (string | number)[]) => {
    for (const [name, kind] of Object.entries(wanted)) {
      const column = of.columns.find((one) => one.ref === name);
      if (column === undefined) out.push({ path, message: `"${of.ref}" has no column "${name}", which the desk reads` });
      else if (!DESK_KIND_TYPES[kind].includes(column.type)) out.push({ path, message: `"${of.ref}.${name}" must be ${DESK_KIND_TYPES[kind].join(' or ')}` });
      else if (kind === 'staff' && column.rules?.['staff'] !== true) out.push({ path, message: `"${of.ref}.${name}" holds a staff member: mark it (rules.staff)` });
    }
  };
  // A word the engine writes or reads by meaning holds the engine's values.
  const wordsHold = (of: TableLike, words: Readonly<Record<string, readonly string[]>> | undefined, path: (string | number)[]) => {
    for (const [name, values] of Object.entries(words ?? {})) {
      const column = of.columns.find((one) => one.ref === name);
      if (column?.type === 'enum' && !sameSet(column.enum ?? [], values)) out.push({ path, message: `"${of.ref}.${name}" holds ${values.map((value) => `"${value}"`).join(', ')}` });
    }
  };

  // The tables and their columns.
  columnsHold(table, DESK_TICKET_COLUMNS, here());
  wordsHold(table, DESK_TICKET_WORDS, here());
  for (const key of DESK_TABLE_KEYS) {
    const of = byRef.get(refOf(key));
    if (of === undefined) {
      out.push({ path: here('tables', key), message: `"${refOf(key)}" is not a table of this app` });
      continue;
    }
    if (of.ref === table.ref) out.push({ path: here('tables', key), message: 'the ticket table is not one of the tables it names' });
    columnsHold(of, key in DESK_COLUMNS ? DESK_COLUMNS[key as DeskKeptKey] : DESK_SETUP_COLUMNS[key as DeskSetupKey], here('tables', key));
    wordsHold(of, (DESK_WORDS as Readonly<Partial<Record<DeskTableKey, Readonly<Record<string, readonly string[]>>>>>)[key], here('tables', key));
  }

  // The app's own person columns: a staff member or an agent, named once, beside the shape's.
  const agentsRef = refOf('agents');
  const fixed = new Set<string>([...DESK_TICKET_WORKLOAD.map((column) => `${table.ref}.${column}`), ...Object.entries(DESK_WORKLOAD).flatMap(([key, columns]) => (columns ?? []).map((column) => `${refOf(key as DeskTableKey)}.${column}`))]);
  const seen = new Set<string>();
  (rule.workload ?? []).forEach((one, w) => {
    const path = here('workload', w);
    const of = byRef.get(one.table);
    const column = of?.columns.find((candidate) => candidate.ref === one.column);
    const named = `${one.table}.${one.column}`;
    if (of === undefined) out.push({ path, message: `"${one.table}" is not a table of this app` });
    else if (column === undefined) out.push({ path, message: `"${one.table}" has no column "${one.column}"` });
    else if (fixed.has(named)) out.push({ path, message: `"${named}" is a person column already: the desk marks it itself` });
    else if (column.rules?.['staff'] !== true && column.references !== agentsRef) out.push({ path, message: `"${named}" is a person column only if it holds a staff member (rules.staff) or links to "${agentsRef}"` });
    else if (seen.has(named)) out.push({ path, message: `"${named}" is named twice` });
    seen.add(named);
  });
  const named = DESK_TABLE_KEYS.map(refOf);
  named.forEach((ref, i) => {
    if (named.indexOf(ref) !== i) out.push({ path: here('tables', DESK_TABLE_KEYS[i]!), message: `"${ref}" is named twice` });
  });

  // The help centre's tables: the columns the desk's search reads and its count of misses writes.
  const help = rule.help;
  if (help !== undefined) {
    for (const key of DESK_HELP_KEYS) {
      const ref = help[key];
      const of = byRef.get(ref);
      if (of === undefined) {
        out.push({ path: here('help', key), message: `"${ref}" is not a table of this app` });
        continue;
      }
      if (of.ref === table.ref || named.includes(ref)) out.push({ path: here('help', key), message: `"${ref}" is a table the desk names already` });
      columnsHold(of, DESK_HELP_COLUMNS[key], here('help', key));
      wordsHold(of, (DESK_HELP_WORDS as Readonly<Partial<Record<DeskHelpKey, Readonly<Record<string, readonly string[]>>>>>)[key], here('help', key));
      for (const set of DESK_HELP_UNIQUE_SETS[key] ?? []) {
        if (!(of.unique ?? []).some((one) => sameSet(one, set))) out.push({ path: here('help', key), message: `"${of.ref}" holds (${set.join(', ')}) unique: declare it under "unique"` });
      }
    }
    if (help.articles === help.misses) out.push({ path: here('help'), message: 'the articles and the missed searches are two tables' });
  }

  const keptRefs = new Set(DESK_KEPT_KEYS.map(refOf));
  const deskRefs = new Set([table.ref, ...keptRefs]);

  // What posts a row once is held unique by the database, so a retry or a second door writes nothing.
  for (const key of DESK_KEPT_KEYS) {
    const of = byRef.get(refOf(key));
    if (of === undefined) continue;
    for (const set of DESK_UNIQUE_SETS[key] ?? []) {
      if (!(of.unique ?? []).some((one) => sameSet(one, set))) out.push({ path: here('tables', key), message: `"${of.ref}" holds (${set.join(', ')}) unique: declare it under "unique"` });
    }
    for (const name of DESK_UNIQUE_COLUMNS[key] ?? []) {
      const column = of.columns.find((one) => one.ref === name);
      if (column !== undefined && column.unique !== true) out.push({ path: here('tables', key), message: `"${of.ref}.${name}" is what posts a row once: make it unique` });
    }
  }
  // A ticket is numbered once: its code is unique.
  const code = table.columns.find((column) => column.ref === 'code');
  if (code !== undefined && code.unique !== true) out.push({ path: here(), message: `"${table.ref}.code" names one ticket: make it unique` });
  // The desk opens tickets itself, from mail, a form and a chat: Adminium must be able to make each one's code.
  if (code !== undefined && code.rules?.['format'] === undefined && code.rules?.['code'] === undefined) {
    out.push({ path: here(), message: `"${table.ref}.code" is made by Adminium for each ticket the desk opens: give it a "format" rule (from a running number) or a "code" rule` });
  }

  // The states are the engine's: six, with fixed meanings, moved only by the door.
  const states = table.states;
  if (!isDoc(states)) out.push({ path: at('states'), message: 'a ticket table keeps the ticket states: declare them' });
  else {
    if (states['column'] !== 'state') out.push({ path: at('states', 'column'), message: 'a ticket keeps its state in "state"' });
    if (states['initial'] !== DESK_INITIAL) out.push({ path: at('states', 'initial'), message: `a ticket starts in "${DESK_INITIAL}"` });
    const moves = isDoc(states['moves']) ? states['moves'] : {};
    const sameMoves =
      sameSet(Object.keys(moves), [...DESK_STATES]) &&
      DESK_STATES.every((state) => {
        const listed = moves[state];
        return Array.isArray(listed) && listed.every((move) => typeof move === 'string') && sameSet(listed as string[], [...DESK_MOVES[state]]);
      });
    if (!sameMoves) out.push({ path: at('states', 'moves'), message: `a ticket moves exactly as the desk does: ${DESK_STATES.map((state) => `${state} → ${DESK_MOVES[state].join(', ') || 'nothing'}`).join('; ')}` });
    if (states['starts'] !== undefined) out.push({ path: at('states', 'starts'), message: 'a ticket starts where the desk decides' });
    if (states['actions'] !== undefined) out.push({ path: at('states', 'actions'), message: 'a ticket is moved through the desk door, not a record button' });
    // A timed move is made by Adminium's own writer, which the door refuses: the desk closes a ticket itself.
    if (states['timed'] !== undefined) out.push({ path: at('states', 'timed'), message: 'a ticket is closed by the desk itself after its set time: it has no timed move' });
  }

  // Nothing works out or stamps what the engine decides, and nothing reads it through a formula.
  const decided = new Set<string>(DESK_DECIDED);
  context.tables.forEach((other) => {
    const pointsAtTicket = new Set(other.columns.filter((column) => column.type === 'fk' && column.references === table.ref).map((column) => column.ref));
    const reads = (name: string): boolean => {
      if (other.ref === table.ref && decided.has(name)) return true;
      const [link, column] = name.split('.');
      return column !== undefined && link !== undefined && pointsAtTicket.has(link) && decided.has(column);
    };
    other.columns.forEach((column) => {
      const rules = column.rules;
      if (rules === undefined) return;
      const where = () => [...at('desk'), 'decided', other.ref, column.ref];
      // A kept row is the door's whole: no formula or stamp of its own writes any of it.
      if ((other.ref === table.ref && decided.has(column.ref)) || (keptRefs.has(other.ref) && other.ref !== table.ref)) {
        if (rules['formula'] !== undefined || rules['stamp'] !== undefined) out.push({ path: where(), message: `"${other.ref}.${column.ref}" is written by the desk door: no formula or stamp writes it` });
      }
      if (rules['formula'] !== undefined && context.formulaColumns(rules['formula'] as never).some(reads)) {
        out.push({ path: where(), message: `the formula of "${other.ref}.${column.ref}" reads a column the desk decides, which it would read before the desk has` });
      }
      const stamp = rules['stamp'];
      if (isDoc(stamp)) {
        const on = Array.isArray(stamp['on']) ? stamp['on'] : [stamp['on']];
        const watched = on.flatMap((one) => (isDoc(one) && Array.isArray(one['columns']) ? one['columns'].map(String) : []));
        if (watched.some(reads)) out.push({ path: where(), message: `the stamp of "${other.ref}.${column.ref}" watches a column the desk decides` });
      }
    });
    // A move of another row must not reach into a desk table, and a desk table's moves carry nothing.
    const otherStates = other.states;
    if (isDoc(otherStates) && Array.isArray(otherStates['effects'])) {
      otherStates['effects'].forEach((effect, e) => {
        if (deskRefs.has(other.ref)) out.push({ path: [...at('desk'), 'effects', other.ref, e], message: `"${other.ref}" is a desk table: its moves carry no effects` });
        else if (isDoc(effect)) {
          const via = other.columns.find((column) => column.ref === effect['via']);
          if (via?.references !== undefined && deskRefs.has(via.references)) out.push({ path: [...at('desk'), 'effects', other.ref, e], message: `a move of "${other.ref}" would change "${via.references}", a desk table` });
        }
      });
    }
    // A child's create moves no desk row: a reply's move is the door's to decide.
    if (isDoc(otherStates) && isDoc(otherStates['children']) && deskRefs.has(other.ref)) {
      for (const [child, rule] of Object.entries(otherStates['children'])) {
        if (isDoc(rule) && rule['moveOnCreate'] !== undefined) out.push({ path: [...at('desk'), 'moveOnCreate', other.ref, child], message: `"${other.ref}" is a desk table: the door moves it, not a new "${child}" row` });
      }
    }
  });

  // Staff-only tables have no public door at all.
  // What people searched for is the owner's to read: the missed searches have no public door either.
  const neverPublic = new Set([...DESK_NEVER_PUBLIC.map(refOf), ...(help === undefined ? [] : [help.misses])]);
  context.publicAccess.forEach((entry, e) => {
    if (neverPublic.has(entry.table)) out.push({ path: ['publicAccess', e, 'table'], message: `"${entry.table}" is for staff alone: it has no public door` });
  });
  context.automations.forEach((automation, a) => {
    const trigger = isDoc(automation.trigger) ? automation.trigger['table'] : undefined;
    for (const action of actionsOf(automation.graph)) {
      const written = action['kind'] === 'record.update' ? trigger : action['kind'] === 'record.create' ? action['table'] : undefined;
      if (typeof written === 'string' && deskRefs.has(written)) out.push({ path: ['automations', a, 'graph'], message: `a rule writes "${written}", a desk table: only the desk door does` });
    }
  });
  context.roles.forEach((role, r) => {
    for (const grant of role.permissions ?? []) {
      const match = /^table:@([^:]+):(.+)$/.exec(grant);
      if (match === null) continue;
      const [ref, action] = [match[1]!, match[2]!];
      if (deskRefs.has(ref) && ['create', 'update', 'delete', 'import', '*'].includes(action)) {
        out.push({ path: ['roles', r, 'permissions'], message: `the role "${role.key}" holds ${grant}: a ticket and its thread change only through the desk door` });
      }
    }
  });
  return out;
}
