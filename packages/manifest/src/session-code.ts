// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A SESSION CODE — "I am here", proved by a short code the teacher shows.
 *
 * A live session's row holds a code Adminium makes (`rules.code`, renewed in
 * the same write that opens it: `renew: { on: { column: "code_opened_at",
 * changed: true } }`). A student's create of an attendance row through this
 * entry carries the code typed, in the `x-adminium-code` header, and is taken
 * only while it is that session's code and the code is open:
 *
 * ```json
 * "sessionCode": { "table": "sessions", "link": "session_id", "column": "code", "opened": "code_opened_at", "minutes": 15 }
 * ```
 *
 *  - the session is the one the row names (`link`): a code of another
 *    session, or one renewed since, opens nothing;
 *  - open from `opened` for `minutes`: before it is opened and after it
 *    closes, the code is expired;
 *  - a wrong code is a guess, held to the visitor's guess limits like every
 *    code a page types; the code itself is never shown by any public entry;
 *  - the code is checked on the entry's plain create, one row at a time, and
 *    nowhere else: the entry takes no change, batch, retry key, dry run, price
 *    check, agreement, person found by address, child rows, shared link or
 *    payment, and no other public entry writes the session column of its
 *    table. Each of those would mark a person present at a session whose code
 *    they never typed.
 */
import { z } from 'zod';

import { refSchema, type ColumnShape, type ReferenceIssue, type TableIndex } from './refs.js';

export const sessionCodeSchema = z
  .object({
    /** The table of sessions, and the entry's column naming one. */
    table: refSchema,
    link: refSchema,
    /** The session's code column (`rules.code`), and the moment it was opened. */
    column: refSchema,
    opened: refSchema,
    /** How long a code stays open. */
    minutes: z.number().int().min(1).max(240),
  })
  .strict();
export type SessionCode = z.infer<typeof sessionCodeSchema>;

interface CodeEntryShape {
  table: string;
  methods: readonly string[];
  select?: readonly string[] | undefined;
  filterable?: readonly unknown[] | undefined;
  searchable?: readonly string[] | undefined;
  orderable?: readonly string[] | undefined;
  writable?: readonly string[] | undefined;
  claimedBy?: unknown;
  sessionCode?: SessionCode | undefined;
  clientKey?: unknown;
  dryRun?: unknown;
  expect?: unknown;
  agrees?: unknown;
  identity?: unknown;
  children?: Readonly<Record<string, ChildWriteShape>> | undefined;
  shareLink?: unknown;
  pay?: unknown;
}

/** A child row of a create, keyed by its table. */
interface ChildWriteShape {
  writable?: readonly string[] | undefined;
  children?: Readonly<Record<string, ChildWriteShape>> | undefined;
}

/** The methods a session-code entry takes: a read, the create the code is typed into, a person taking their own mark away. */
const CODE_METHODS = new Set(['GET', 'POST', 'DELETE']);
/** The entry's words that send its create down another path than the one that checks the code. */
const OTHER_PATHS = ['clientKey', 'dryRun', 'expect', 'agrees', 'identity', 'children', 'shareLink', 'pay'] as const;
const WRITES = new Set(['POST', 'PATCH', 'PUT', 'BATCH']);

/** Every child row, at any depth, an entry's create writes. */
function childWrites(children: Readonly<Record<string, ChildWriteShape>> | undefined, path: (string | number)[]): { table: string; writable: readonly string[]; path: (string | number)[] }[] {
  return Object.entries(children ?? {}).flatMap(([name, child]) => [{ table: name, writable: child.writable ?? [], path: [...path, 'children', name] }, ...childWrites(child.children, [...path, 'children', name])]);
}

const TIMESTAMPS = ['timestamptz', 'timestamp', 'datetime'];

export function sessionCodeIssues(entries: readonly CodeEntryShape[], index: TableIndex): ReferenceIssue[] {
  const out: ReferenceIssue[] = [];
  const codes = new Set<string>();
  /** Per table, the session columns a code guards there. */
  const links = new Map<string, string[]>();
  entries.forEach((entry, i) => {
    const code = entry.sessionCode;
    if (code === undefined) return;
    const at = (...rest: (string | number)[]) => ['publicAccess', i, 'sessionCode', ...rest];
    if (!entry.methods.includes('POST')) out.push({ path: at(), message: 'a session code is typed into a create: the entry takes POST' });
    if (entry.claimedBy === undefined) out.push({ path: at(), message: 'a session code marks a signed-in person present: the entry is claimed (claimedBy)' });
    for (const method of entry.methods) {
      if (!CODE_METHODS.has(method)) out.push({ path: ['publicAccess', i, 'methods'], message: `a session code is checked on the create alone: an entry with one takes GET, POST and DELETE, never ${method}` });
    }
    for (const word of OTHER_PATHS) {
      if (entry[word] !== undefined) out.push({ path: ['publicAccess', i, word], message: `a session code is checked on the plain create alone: an entry with one has no "${word}"` });
    }
    if (index.table(code.table) === undefined) {
      out.push({ path: at('table'), message: `"${code.table}" is not a table of the app` });
      return;
    }
    const column = (table: string, ref: string, path: (string | number)[], ok: (c: ColumnShape & { rules?: Record<string, unknown> }) => boolean, what: string) => {
      const found = index.column(table, ref) as (ColumnShape & { rules?: Record<string, unknown> }) | undefined;
      if (found === undefined) out.push({ path: at(...path), message: `"${table}.${ref}" is not a column` });
      else if (!ok(found)) out.push({ path: at(...path), message: `"${table}.${ref}" is ${what}` });
    };
    column(entry.table, code.link, ['link'], (c) => c.type === 'fk' ? c.references === code.table : true, `a link to "${code.table}"`);
    if (!(entry.writable ?? []).includes(code.link)) out.push({ path: at('link'), message: `"${code.link}" names the session the person is at: it is writable` });
    column(code.table, code.column, ['column'], (c) => c.rules?.['code'] !== undefined, 'a code Adminium makes (rules.code)');
    column(code.table, code.opened, ['opened'], (c) => TIMESTAMPS.includes(c.type) && c.nullable === true, 'a moment that may be empty');
    codes.add(`${code.table}.${code.column}`);
    links.set(entry.table, [...(links.get(entry.table) ?? []), code.link]);
  });
  if (codes.size === 0) return out;
  // Only the entry that checks the code names the session a mark is at.
  entries.forEach((entry, i) => {
    const own = entry.sessionCode !== undefined;
    const writes = [
      ...(entry.methods.some((method) => WRITES.has(method)) ? [{ table: entry.table, writable: entry.writable ?? [], path: ['publicAccess', i, 'writable'] as (string | number)[], self: own }] : []),
      ...childWrites(entry.children, ['publicAccess', i]).map((child) => ({ ...child, path: [...child.path, 'writable'], self: false })),
    ];
    for (const write of writes) {
      if (write.self) continue;
      for (const link of links.get(write.table) ?? []) {
        if (write.writable.includes(link)) out.push({ path: write.path, message: `"${write.table}.${link}" names a session whose code is typed: only the entry that checks the code writes it` });
      }
    }
  });
  // The code is the teacher's to show in the room, never a page's to read.
  entries.forEach((entry, i) => {
    for (const [word, shown] of [
      ['select', entry.select ?? []],
      ['searchable', entry.searchable ?? []],
      ['orderable', entry.orderable ?? []],
      ['filterable', (entry.filterable ?? []).map((one) => (typeof one === 'string' ? one : (one as { column: string }).column))],
    ] as const) {
      for (const column of shown) {
        if (codes.has(`${entry.table}.${column}`)) out.push({ path: ['publicAccess', i, word], message: `"${entry.table}.${column}" is a session's code: no public entry shows, filters, searches or orders by it` });
      }
    }
  });
  return out;
}
