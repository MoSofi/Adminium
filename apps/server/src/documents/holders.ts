// SPDX-License-Identifier: MIT
/**
 * WHOM A DOCUMENT WAS DRAWN FOR.
 *
 * A document prints its row as it stood when it was drawn: the client it was
 * for, their address, what they were to pay. The row moves on. An invoice is
 * drafted for one client and sent to another; an order is moved to the person
 * who really placed it. Whoever reaches the row NOW is then not the person on
 * the document, and a public door that asks only about the row hands one
 * person another's paper.
 *
 * So a document says, from the moment it is drawn, whose it was: for every way
 * a customer's key reads its row (a READING), the person the row belonged to
 * then — or nobody, where that reading did not show the row at all (a draft,
 * which the entry's own filter keeps from customers). The public doors, and an
 * email that carries the document, ask the same question of it:
 *
 *   drawn while this reading showed the row to THIS person?
 *
 * The office is not asked: it sees every document of a row it may read.
 *
 * ─── A READING IS NAMED BY WHAT IT ASKS ────────────────────────────────────
 *
 * Its table, its conditions, the column that says whose a row is, and the same
 * of each parent it is seen under, hashed. Not the key's id or the entry's
 * name: a key made again asks the same thing, and an entry whose filter an
 * update changed asks another.
 *
 * ─── A DOCUMENT ONLY IN SOME STATES ────────────────────────────────────────
 *
 * An entry may open a kind only while its row stands so (an invoice once it
 * is paid: `declared.ts`). That is a reading of its own, the entry's with the
 * condition added, and it is asked of THEN alone: an invoice drawn while the
 * order was unpaid is not the customer's when it is paid (theirs is drawn
 * anew), and one drawn while it was paid stays theirs when it is cancelled.
 *
 * ─── A ROW'S OWN LINK ──────────────────────────────────────────────────────
 *
 * Opened by a code in the row, it names no person. Whose the row was is then
 * what the row says beside it: the person another reading finds on the same
 * row, and the addresses the link may be emailed to. A new code for another
 * address is another reader's link, whoever the row names.
 *
 * Every person, address and code is kept only as a hash, salted for each
 * document: a person's own column may well be their address.
 *
 * ─── DOCUMENTS FROM BEFORE THIS WAS WRITTEN DOWN ───────────────────────────
 *
 * They carry no such word, and must neither open to a stranger nor vanish from
 * the person they were always for. What is known is asked, in this order:
 *
 *  1. The audit log: every change of the row, and of the parents it is seen
 *     under, since the document was drawn. It says who held the row then and
 *     whether the reading showed it — as long as it reaches back to the
 *     drawing of this document (its own entry is there) and no change of many
 *     rows at once, which names none of them, was made on the table since.
 *  2. What the document prints of the person: the same as they are called now,
 *     or not. Something else, which no change in the log explains, is a row
 *     moved past Adminium.
 *
 * Known to be another's, or a draft: not shown. Known to be theirs: shown.
 * Neither known: not shown; asked for again, it is drawn anew.
 */
import { createHash, randomBytes } from 'node:crypto';

import type { Dialect } from '@adminium/engine';
import { auditEntityKeyOf, auditRepo, publicKeysRepo, type DocumentClaim, type DocumentHolders, type DocumentProfile, type DocumentRow, type MetaDb } from '@adminium/meta';
import type { Kysely } from 'kysely';

import type { ConnectionManager, SourceDatabase } from '../connections/manager.js';
import { compileFilter, type RecordFilter } from '../crud/filters.js';
import { tableRulesFor } from '../crud/column-rules.js';
import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import { sameValue } from '../crud/write-values.js';
import { keyIsLive } from '../public-api/keys.js';
import { mandatoryAt, type ScopeWhere } from '../public-api/relative-filters.js';
import type { PublicKeyResolver, ResolvedKey } from '../public-api/resolve.js';
import { createPublicResolver, createPublicViews } from '../public-api/runtime.js';
import { readByAnyone } from '../public-api/visible-with.js';
import { declaredDocuments } from './declared.js';
import { VISIBLE_WITH_MAX_STEPS, type CompiledResource, type CompiledScope } from '../public-api/scope.js';
import { dayOf } from './statement.js';
import type { ProfileMapping } from './subject.js';

type Row = Record<string, unknown>;

/** One table a reading passes: its rows, narrowed by `where`, and how the next one up is found from them. */
interface Rung {
  table: ResolvedTable;
  where: ScopeWhere;
  up: { local: string; foreign: string } | null;
}

/** One way a customer's key reads a row, down to the column that says whose it is. */
export interface Reading {
  /** What it asks, hashed: the name a document keeps its answer under. */
  key: string;
  /** The document's own table first, then each parent. */
  rungs: readonly Rung[];
  timezone: string;
  /** It asks for a state the document opens in: how the row stood then is asked, however it stands now. */
  inState: boolean;
  /**
   * The last table's column holding the person, and the table of the people
   * (no column: a list anyone reads, whose children are anyone's) — or, for a
   * row's own link, its code and what beside it says whose the row is.
   */
  end: { person: string | null; people: string | null } | { code: string; addresses: readonly string[] };
}

/** Whom a row of a list anyone reads belongs to. */
const ANYONE = '*';

/** What a row says of whom it belongs to, through one reading, unhashed. No entry at all: the reading does not show it. */
type Said = { person: string } | { code: string; addresses: Readonly<Record<string, string>>; people: Readonly<Record<string, string>> };

const text = (value: unknown): string => (value === null || value === undefined ? '' : value instanceof Uint8Array ? Buffer.from(value).toString('hex') : value instanceof Date ? value.toISOString() : String(value));
const plain = (value: unknown): string => (Array.isArray(value) ? value.map(text).join(' ') : text(value)).replace(/\s+/g, ' ').trim().toLowerCase();

/** A text as MySQL's usual collations compare it. */
const folded = (value: string): string => value.normalize('NFKD').replace(/\p{M}+/gu, '').toLowerCase().trimEnd();

/** How soon after a drawing began a change may have been made before its row was read: which came first, nobody can say. */
const READ_MS = 2_000;

/** The changes of many rows the log tells of in one entry, naming none of them: their table, and since a later version the columns. */
const MANY_ROWS = ['record.bulk-update', 'record.import', 'record.undo'];
/** How late an entry may be written after the moment it carries. */
const LATE_MS = 60_000;

/** The columns a reading's own conditions ask about. */
function conditionsOf(where: ScopeWhere): string[] {
  const out = where.relative.map((condition) => condition.column);
  const walk = (filter: RecordFilter): void => {
    if ('and' in filter) filter.and.forEach(walk);
    else if ('or' in filter) filter.or.forEach(walk);
    else out.push(filter.column);
  };
  if (where.fixed !== null) walk(where.fixed);
  return out;
}

/**
 * Whether the log of changes tells every move of a column. A figure Adminium
 * works out (a total of other rows, a balance, a formula, an add-on's answer)
 * moves with no entry of its own, and a personal one is kept hidden there.
 */
function toldByLog(view: SnapshotView, table: ResolvedTable, column: string): boolean {
  if (table.columns.get(column)?.masked !== false) return false;
  const rules = tableRulesFor({ view, table });
  if (rules === null) return true;
  const own = [...(rules.readOnly ?? []), ...(rules.formulas ?? []).map((one) => one.column), ...(rules.heard ?? []), ...(rules.priced ?? []), ...(rules.secondFactors ?? []).map((one) => one.column)];
  return !own.includes(column);
}

/** A value as one of its column is put in order: a day as its text, a moment and a number as numbers. */
function ordered(value: unknown, type: string | undefined): number | string | null {
  if (value === null || value === undefined) return null;
  if (type === 'date') return value instanceof Date || (typeof value === 'string' && value.length > 10) ? dayOf(new Date(value)) : String(value);
  if (type === 'timestamp' || type === 'timestamptz') return new Date(value as string).getTime();
  const number = Number(value);
  return typeof value === 'boolean' || Number.isNaN(number) ? String(value) : number;
}

/** Whether a row as it once stood passes a filter: what the database would have said, for the plain comparisons; anything else is no. */
function meets(filter: RecordFilter, row: Row, table: ResolvedTable): boolean {
  if ('and' in filter) return filter.and.every((one) => meets(one, row, table));
  if ('or' in filter) return filter.or.some((one) => meets(one, row, table));
  const value = row[filter.column];
  const empty = value === null || value === undefined;
  if (filter.op === 'is_null') return empty;
  if (filter.op === 'not_null') return !empty;
  if (empty) return false;
  const type = table.columns.get(filter.column)?.logicalType;
  const against = (other: unknown): number => {
    const [a, b] = [ordered(value, type), ordered(other, type)];
    return a === null || b === null || typeof a !== typeof b ? Number.NaN : a < b ? -1 : a > b ? 1 : 0;
  };
  const same = (other: unknown): boolean => sameValue(value, other) || against(other) === 0;
  switch (filter.op) {
    case 'eq':
      return same(filter.value);
    case 'neq':
      return !same(filter.value);
    case 'gt':
      return against(filter.value) > 0;
    case 'gte':
      return against(filter.value) >= 0;
    case 'lt':
      return against(filter.value) < 0;
    case 'lte':
      return against(filter.value) <= 0;
    case 'in':
      return Array.isArray(filter.value) && filter.value.some(same) !== (filter.negate === true);
    default:
      return false;
  }
}

/** A resource's own conditions and the state a document opens in, as one. */
const inStateToo = (where: ScopeWhere, when: RecordFilter): ScopeWhere => ({ ...where, fixed: where.fixed === null ? when : { and: [where.fixed, when] } });

/**
 * The reading a resource of a key's scope makes of its rows, or null for one
 * that is nobody's own; with `when`, only of the rows that stand so.
 */
export function readingOf(scope: CompiledScope, resource: CompiledResource, view: SnapshotView, when: RecordFilter | null = null): Reading | null {
  const rungs: Rung[] = [];
  let at = resource;
  const seen = new Set<string>();
  const claim = scope.claim ?? null;
  const own = claim !== null && claim.strategy === 'token';
  let column: string | null = null;
  for (;;) {
    if (seen.has(at.ref) || rungs.length > VISIBLE_WITH_MAX_STEPS) return null;
    seen.add(at.ref);
    let table: ResolvedTable;
    try {
      table = view.table(at.table);
    } catch {
      return null;
    }
    column = at.claim?.column ?? at.claim?.via?.localColumn ?? null;
    const link = at.visibleWith ?? null;
    let up: Rung['up'] = column === null && link !== null ? { local: link.localColumn, foreign: link.foreignColumn } : null;
    let next = up === null ? undefined : scope.byRef.get(link!.ref);
    // A child of the link's own row, claimed by its key: whose it is stands on that row.
    if (own && column !== null && at.ref !== claim.ref) {
      next = scope.byRef.get(claim.ref);
      const foreign = at.claim?.via?.foreignColumn ?? next?.claim?.column;
      if (next === undefined || foreign === undefined) return null;
      up = { local: column, foreign };
    }
    rungs.push({ table, where: when !== null && rungs.length === 0 ? inStateToo(at.where, when) : at.where, up });
    if (up === null) break;
    if (next === undefined) return null;
    at = next;
  }
  // Nobody's column: a list anyone reads. Its children are anyone's; its own rows' documents are nobody's to open.
  if (column === null && (own || rungs.length === 1 || !readByAnyone(at))) return null;
  let people: string | null = null;
  const identity = at.claim?.ref ?? claim?.ref;
  if (!own && column !== null && identity !== undefined) {
    try {
      people = view.table(scope.byRef.get(identity)?.table ?? '').id;
    } catch {
      people = null;
    }
  }
  const code = own ? claim.match[0] : undefined;
  if (own && code === undefined) return null;
  const end: Reading['end'] = code !== undefined ? { code, addresses: claim?.address ?? [] } : { person: column, people };
  const timed = rungs.some((rung) => rung.where.relative.length > 0);
  const asked = JSON.stringify([rungs.map((rung) => [rung.table.id, rung.where.fixed, rung.where.relative, rung.up?.local ?? null, rung.up?.foreign ?? null]), timed ? scope.timezone : null, end]);
  return { key: createHash('sha256').update(asked).digest('hex').slice(0, 24), rungs, timezone: scope.timezone, inState: when !== null, end };
}

/** Whether a link points at the key a row is known by. */
const isByKey = (view: SnapshotView, to: { tableId: string; columns: readonly string[] }): boolean => {
  const { primaryKey } = view.table(to.tableId);
  return primaryKey.length === 1 && primaryKey[0] === to.columns[0];
};

/** The links that lead from a table's rows to the rows of one of these tables, by their keys: each its columns, one table after the other, and only the shortest ways. */
export function waysTo(view: SnapshotView, tableId: string, targets: ReadonlySet<string>): { table: string; column: string; to: string; key: string }[][] {
  let ways: { table: string; column: string; to: string; key: string }[][] = [[]];
  for (let step = 0; step < VISIBLE_WITH_MAX_STEPS; step += 1) {
    ways = ways.flatMap((way) => {
      const at = way.at(-1)?.to ?? tableId;
      return view.model.relations
        .filter((relation) => relation.through === null && relation.from.tableId === at && relation.from.columns.length === 1 && relation.to.columns.length === 1 && !way.some((one) => one.table === relation.to.tableId) && relation.to.tableId !== at && (!targets.has(relation.to.tableId) || isByKey(view, relation.to)))
        .map((relation) => [...way, { table: at, column: relation.from.columns[0]!, to: relation.to.tableId, key: relation.to.columns[0]! }]);
    });
    const there = ways.filter((way) => targets.has(way.at(-1)!.to));
    if (there.length > 0) return there;
  }
  return [];
}

export function createDocumentHolders(deps: { meta: MetaDb; manager: Pick<ConnectionManager, 'data'>; resolver?: PublicKeyResolver | undefined; views?: { viewFor(connectionId: string): Promise<SnapshotView | null> } | undefined }) {
  const views = deps.views ?? createPublicViews(deps.meta);
  const resolver = deps.resolver ?? createPublicResolver(deps.meta, views);

  /** The live customer keys of a document's owner (an app, or null for an operator's own) on its connection. */
  async function keysOf(connectionId: string, owner: string | null): Promise<ResolvedKey[]> {
    const out: ResolvedKey[] = [];
    for (const row of await publicKeysRepo(deps.meta).list()) {
      if ((row.managedBy ?? null) !== owner || row.side === 'staff' || !keyIsLive(row, Date.now())) continue;
      const key = await resolver.resolveId!(row.id);
      if (key !== null && key.connectionId === connectionId) out.push(key);
    }
    return out;
  }

  /** Every reading of a table's rows by its document's owner's keys, and the columns that name a person on each last table. */
  async function readingsOn(profile: Pick<DocumentProfile, 'connectionId' | 'ownerApp' | 'table' | 'kind'>, view: SnapshotView): Promise<{ readings: Reading[]; people: ReadonlyMap<string, ReadonlySet<string>> }> {
    const readings = new Map<string, Reading>();
    const people = new Map<string, Set<string>>();
    const declared = profile.ownerApp === null ? null : await declaredDocuments(deps.meta, profile.ownerApp, profile.connectionId);
    for (const key of await keysOf(profile.connectionId, profile.ownerApp)) {
      for (const resource of key.scope.byRef.values()) {
        if (resource.kind !== 'records' || resource.ofStaff === true || !resource.actions.has('read')) continue;
        const reading = readingOf(key.scope, resource, view);
        if (reading === null) continue;
        const last = reading.rungs.at(-1)!;
        if ('person' in reading.end && reading.end.person !== null && !last.table.primaryKey.includes(reading.end.person)) {
          people.set(last.table.id, (people.get(last.table.id) ?? new Set()).add(reading.end.person));
        }
        if (reading.rungs[0]!.table.id !== profile.table) continue;
        readings.set(reading.key, reading);
        const when = declared?.get(resource.ref)?.get(profile.kind) ?? null;
        const inState = when === null ? null : readingOf(key.scope, resource, view, when);
        if (inState !== null) readings.set(inState.key, inState);
      }
    }
    return { readings: [...readings.values()], people };
  }

  interface Source {
    db: Kysely<SourceDatabase>;
    dialect: Dialect;
    view: SnapshotView;
  }

  async function sourceOf(connectionId: string): Promise<Source | null> {
    const view = await views.viewFor(connectionId);
    if (view === null) return null;
    const { db, dialect } = await deps.manager.data(connectionId);
    return { db: db as Kysely<SourceDatabase>, dialect, view };
  }

  /** Rows of one table by equality on some columns, narrowed by a filter. */
  async function rowsBy(source: Source, table: ResolvedTable, match: readonly (readonly [string, unknown])[], columns: Iterable<string>, filter: RecordFilter | null): Promise<Row[]> {
    const wanted = [...new Set([...columns, ...table.primaryKey])].filter((column) => table.columns.has(column));
    let query = source.db.selectFrom(table.id as never).select(wanted.map((column) => source.db.dynamic.ref(column)) as never);
    for (const [column, value] of match) query = query.where(source.db.dynamic.ref(column) as never, '=', value as never);
    if (filter !== null) {
      const ctx = { view: source.view, table, canReadPii: true, dynamic: source.db.dynamic, dialect: source.dialect };
      query = query.where((eb) => compileFilter(eb as never, ctx, filter));
    }
    return (await query.limit(100).execute()) as Row[];
  }

  /** What the last row of a reading says of whom it belongs to. */
  function saidBy(reading: Reading, row: Row, people: ReadonlyMap<string, ReadonlySet<string>>): Said | null {
    const end = reading.end;
    if ('person' in end) {
      const person = end.person === null ? ANYONE : text(row[end.person]);
      return person === '' ? null : { person };
    }
    const named = people.get(reading.rungs.at(-1)!.table.id) ?? new Set<string>();
    return {
      code: text(row[end.code]),
      addresses: Object.fromEntries(end.addresses.map((column) => [column, plain(row[column])])),
      people: Object.fromEntries([...named].map((column) => [column, text(row[column])])),
    };
  }

  const endColumns = (reading: Reading, people: ReadonlyMap<string, ReadonlySet<string>>): string[] =>
    'person' in reading.end ? (reading.end.person === null ? [] : [reading.end.person]) : [reading.end.code, ...reading.end.addresses, ...(people.get(reading.rungs.at(-1)!.table.id) ?? [])];

  /** Whom the row belongs to now, through each reading: nobody where the reading does not show it. */
  async function sayings(source: Source, reading: Reading, pk: Readonly<Row>, people: ReadonlyMap<string, ReadonlySet<string>>, now: Date, whole = false): Promise<Said[]> {
    let matches: (readonly (readonly [string, unknown])[])[] = [reading.rungs[0]!.table.primaryKey.map((column) => [column, pk[column]] as const)];
    let rows: Row[] = [];
    for (const rung of reading.rungs) {
      rows = [];
      const wanted = rung.up === null ? endColumns(reading, people) : [rung.up.local];
      for (const match of matches) rows.push(...(await rowsBy(source, rung.table, match, wanted, whole ? null : mandatoryAt(rung.where, rung.table, reading.timezone, now))));
      const up = rung.up;
      if (up !== null) {
        const next = new Map(rows.filter((row) => row[up.local] !== null && row[up.local] !== undefined).map((row) => [text(row[up.local]), row[up.local]]));
        matches = [...next.values()].map((value) => [[up.foreign, value] as const]);
      }
    }
    return rows.map((row) => saidBy(reading, row, people)).filter((said): said is Said => said !== null);
  }

  /**
   * Whether a row's person is the one asked about, as its database compares
   * them: MySQL finds a row by its text whatever its case and accents.
   */
  const isPerson = (dialect: Dialect, value: string, holder: string): boolean => value === holder || (dialect === 'mysql' && folded(value) === folded(holder));

  const hashed = (salt: string, value: string): string => createHash('sha256').update(`${salt}\u0000${value}`).digest('hex').slice(0, 32);

  /** One saying as a document keeps it: nothing of it but as a hash. */
  function kept(said: Said, salt: string): string {
    if ('person' in said) return hashed(salt, said.person);
    const named = (values: Readonly<Record<string, string>>): Record<string, string> =>
      Object.fromEntries(Object.keys(values).sort().map((column) => [column, values[column] === '' ? '' : hashed(salt, values[column]!)]));
    return JSON.stringify({ code: hashed(salt, said.code), addresses: named(said.addresses), people: named(said.people) });
  }

  /**
   * Whether what a document keeps of its row's own link still holds: the
   * people named beside the code are the row's now; with none named (a
   * guest), its addresses are, so that a corrected one closes the document
   * until it is asked for again; with neither, the code itself is the same.
   * Another code for another address was given to somebody else, whoever the
   * row names.
   */
  function sameLink(then: string, now: string): boolean {
    const [was, is] = [JSON.parse(then), JSON.parse(now)] as [Extract<Said, { code: string }>, Extract<Said, { code: string }>];
    const same = (part: 'people' | 'addresses', values: readonly [string, string][]): boolean => values.every(([column, value]) => (is[part][column] ?? '') === value);
    const filled = (part: 'people' | 'addresses') => Object.entries(was[part]).filter(([, value]) => value !== '');
    if (was.code !== is.code && !same('addresses', Object.entries(was.addresses))) return false;
    for (const part of ['people', 'addresses'] as const) {
      const named = filled(part);
      if (named.length > 0) return same(part, named);
    }
    return was.code === is.code;
  }

  /** What a document drawn of this row now would keep: whom it is for, by each reading of its owner's keys. */
  async function holding(profile: DocumentProfile, pk: Readonly<Row>): Promise<{ by: ReadonlyMap<string, readonly Said[]>; readings: readonly Reading[]; people: ReadonlyMap<string, ReadonlySet<string>> } | null> {
    const source = await sourceOf(profile.connectionId);
    if (source === null) return null;
    const { readings, people } = await readingsOn(profile, source.view);
    const by = new Map<string, readonly Said[]>();
    const now = new Date();
    for (const reading of readings) by.set(reading.key, await sayings(source, reading, pk, people, now));
    return { by, readings, people };
  }
  type Holding = NonNullable<Awaited<ReturnType<typeof holding>>>;

  /**
   * What is written on a document read between `before` and `after`: a reading
   * whose answer moved meanwhile is kept as nobody's, since what was read may
   * be the one's or the other's.
   */
  function stamp(before: Holding, after: Holding): DocumentHolders {
    const salt = randomBytes(12).toString('hex');
    const by: Record<string, string[]> = {};
    for (const [key, said] of after.by) {
      const was = before.by.get(key);
      by[key] = was !== undefined && JSON.stringify(was) === JSON.stringify(said) ? [...new Set(said.map((one) => kept(one, salt)))] : [];
    }
    return { salt, by };
  }

  // ─── documents that keep no word of it ─────────────────────────────────────

  type Change = { at: number; before: Row | null; after: Row | null };

  async function changesOf(connectionId: string, table: ResolvedTable, row: Row, since: number): Promise<Change[]> {
    const key = auditEntityKeyOf({ table: table.id, pk: Object.fromEntries(table.primaryKey.map((column) => [column, row[column]])) as never });
    return await auditRepo(deps.meta).changesSince(connectionId, key.entityTable, [key.entityId], since);
  }

  /**
   * The changes of many rows at once the log holds, by connection: when, and
   * of which table (null: it does not say). Kept, as the log only grows, and
   * read on from a minute before the last look, for one written late.
   */
  interface ManyRows {
    at: number;
    table: string | null;
    /** The columns it moved; null: it does not say. */
    columns: readonly string[] | null;
  }
  const many = new Map<string, { upTo: number; entries: Map<string, ManyRows> }>();

  /** Whether many rows of a table at once were changed since, in a column that is asked about: the log says how many, never which. */
  async function manyChanged(connectionId: string, asks: ReadonlyMap<string, ReadonlySet<string>>, since: number): Promise<boolean> {
    const seen = many.get(connectionId) ?? { upTo: 0, entries: new Map<string, ManyRows>() };
    const asked = Date.now();
    for (const entry of await auditRepo(deps.meta).entriesNamed(connectionId, 'data', MANY_ROWS, seen.upTo - LATE_MS)) {
      const { table, columns, updated } = entry.after ?? {};
      // An import that only added rows changed none that a document was drawn of.
      if (updated === 0) continue;
      seen.entries.set(entry.id, { at: entry.at, table: typeof table === 'string' ? table : null, columns: Array.isArray(columns) ? columns.map(String) : null });
    }
    seen.upTo = asked;
    many.set(connectionId, seen);
    return [...seen.entries.values()].some((entry) => {
      if (entry.at < since) return false;
      if (entry.table === null) return true;
      const asked = asks.get(entry.table);
      return asked !== undefined && (entry.columns === null || entry.columns.some((column) => asked.has(column)));
    });
  }

  /** A column as it stood at the first of these changes: what the first one that moved it says it was, else as it is. */
  function stood(changes: readonly Change[], row: Row, column: string): { value: unknown; moved: boolean } {
    for (const { before, after } of changes) {
      if (before === null || after === null || !(column in before) || !(column in after) || sameValue(before[column], after[column])) continue;
      return { value: before[column], moved: true };
    }
    return { value: row[column], moved: false };
  }

  /** What a document prints of the person it is for, against what they are called now. */
  async function printed(source: Source, profile: DocumentProfile, document: DocumentRow, reading: Reading, row: Row): Promise<{ says: 'same' | 'other' | 'nothing'; readdressed: boolean; from: { table: ResolvedTable; row: Row }[] }> {
    const base = reading.rungs[0]!.table;
    const last = reading.rungs.at(-1)!.table;
    const people = 'person' in reading.end ? reading.end.people : null;
    const own = new Set('code' in reading.end && last.id === base.id ? reading.end.addresses : []);
    const fields = (document.subject?.['fields'] ?? {}) as Row;
    const linked = new Map<string, { slot: string; column: string }[]>();
    const here: { slot: string; column: string }[] = [];
    for (const [slot, mapped] of Object.entries(profile.mapping as ProfileMapping)) {
      if (!('column' in mapped) || plain(fields[slot]) === '') continue;
      if ('ref' in mapped) linked.set(mapped.ref, [...(linked.get(mapped.ref) ?? []), { slot, column: mapped.column }]);
      else if (own.has(mapped.column) || base.columns.get(mapped.column)?.masked === true) here.push({ slot, column: mapped.column });
    }
    let [same, other] = [0, 0];
    const from: { table: ResolvedTable; row: Row }[] = [];
    const compare = (table: ResolvedTable, now: Row | undefined, slots: readonly { slot: string; column: string }[]): void => {
      if (now !== undefined) from.push({ table, row: now });
      for (const { slot, column } of slots) if (now !== undefined && plain(fields[slot]) === plain(now[column])) same += 1; else other += 1;
    };
    if (here.length > 0) compare(base, row, here);
    const readdressed = here.some(({ slot, column }) => own.has(column) && plain(fields[slot]) !== plain(row[column]));
    for (const [ref, slots] of linked) {
      const target = source.view.model.relations.find((relation) => relation.through === null && relation.from.tableId === base.id && relation.from.columns.length === 1 && relation.from.columns[0] === ref && relation.to.columns.length === 1)?.to;
      if (target === undefined || target.tableId !== people || row[ref] === null || row[ref] === undefined) continue;
      const table = source.view.table(target.tableId);
      compare(table, (await rowsBy(source, table, [[target.columns[0]!, row[ref]]], slots.map((slot) => slot.column), null))[0], slots);
    }
    return { says: other > 0 ? 'other' : same > 0 ? 'same' : 'nothing', readdressed, from };
  }

  /** The question, answered for a document that keeps no word of whom it was for, on this reading of a row it shows now. */
  async function drawnForThen(profile: DocumentProfile, document: DocumentRow, reading: Reading, pk: Readonly<Row>, holder: string | null, named: ReadonlyMap<string, ReadonlySet<string>>): Promise<boolean> {
    const source = await sourceOf(profile.connectionId);
    if (source === null || document.subject === null) return false;
    const since = document.createdAt;
    const base = reading.rungs[0]!.table;
    const [first] = await rowsBy(source, base, base.primaryKey.map((column) => [column, pk[column]] as const), base.columns.keys(), null);
    if (first === undefined) return false;
    const changesHere = await changesOf(profile.connectionId, base, first, since);
    // The log reaches back to this drawing, no change in it is too long to be kept whole, and none is of many rows at once.
    /** What the reading asks of a row of one of its tables: its conditions, its link up, or whose it is. */
    const asksOf = (rung: Rung): string[] => [...conditionsOf(rung.where), ...(rung.up === null ? endColumns(reading, named) : [rung.up.local])];
    const asks = new Map<string, Set<string>>();
    for (const [at, rung] of reading.rungs.entries()) {
      // The key a child finds its parent by, too: another row may have taken it.
      const foreign = at === 0 ? [] : [reading.rungs[at - 1]!.up!.foreign];
      asks.set(rung.table.id, new Set([...(asks.get(rung.table.id) ?? []), ...asksOf(rung), ...foreign, ...rung.table.primaryKey]));
    }
    let known =
      changesHere.some(({ after }) => after?.['documentId'] === document.id) &&
      !(await manyChanged(profile.connectionId, asks, since));

    // A state the log does not tell of: how the row stood then, nobody can say.
    if (reading.inState && !conditionsOf(reading.rungs[0]!.where).every((column) => toldByLog(source.view, base, column))) return false;

    let [row, changes] = [first, changesHere];
    for (const [at, rung] of reading.rungs.entries()) {
      if (changes.some(({ before, after }) => before === null && after === null)) known = false;
      // Changed while the document was being drawn: before or after it was read, nobody can say.
      const watched = asksOf(rung);
      if (changes.some((change) => change.at <= since + READ_MS && watched.some((column) => stood([change], row, column).moved))) return false;
      // Was the row one this reading showed? Only where something it asks about has moved since.
      const filter = mandatoryAt(rung.where, rung.table, reading.timezone, new Date(since));
      if (reading.inState || rung.where.relative.length > 0 || conditionsOf(rung.where).some((column) => stood(changes, row, column).moved)) {
        const then = Object.fromEntries([...rung.table.columns.keys()].map((column) => [column, stood(changes, row, column).value]));
        if (filter !== null && !meets(filter, then, rung.table)) return false;
      }
      const parent = reading.rungs[at + 1]?.table;
      if (rung.up === null || parent === undefined) break;
      // Under another parent then: that one's person, whoever they were.
      if (stood(changes, row, rung.up.local).moved) return false;
      const above = await rowsBy(source, parent, [[rung.up.foreign, row[rung.up.local]]], parent.columns.keys(), null);
      if (above.length !== 1) return false;
      row = above[0]!;
      changes = await changesOf(profile.connectionId, parent, row, since);
    }

    // Which state the row was in, only a whole log can say: what the document prints of the person does not.
    if (reading.inState && !known) return false;

    // Whose was it? Moved from one person to another since: not this one's.
    const end = reading.end;
    const last = reading.rungs.at(-1)!.table;
    if ('person' in end) {
      // Anyone's; or a person's own row, which is theirs for as long as there is one.
      if (end.person === null || (reading.rungs.length === 1 && last.primaryKey.includes(end.person))) return true;
      if (holder === null || !isPerson(source.dialect, text(row[end.person]), holder)) return false;
      if (!isPerson(source.dialect, text(stood(changes, row, end.person).value), holder)) return false;
      if (last.columns.get(end.person)?.masked === true) known = false;
    } else {
      const people = [...(named.get(last.id) ?? [])];
      for (const column of people) {
        const was = text(stood(changes, row, column).value);
        if (was !== '' && was !== text(row[column])) return false;
      }
      // The log keeps no address and no code: with no person beside them, only what the document prints can say.
      if (!people.some((column) => text(row[column]) !== '' && text(stood(changes, row, column).value) !== '' && last.columns.get(column)?.masked !== true)) known = false;
    }

    const print = await printed(source, profile, document, reading, first);
    if (print.says === 'same') return true;
    if (!known) return false;
    if (print.says === 'nothing') return true;
    // The address its own link goes to is another now; whether its code is too, the log does not say.
    if (print.readdressed) return false;
    // It prints them otherwise than they are called now: theirs still, if their details were changed since — and the log says so.
    for (const { table, row: person } of print.from) {
      const theirs = person === first ? changesHere : await changesOf(profile.connectionId, table, person, since);
      if (theirs.some(({ before, after }) => before !== null && after !== null)) return true;
    }
    return false;
  }

  /** Whether a document drawn before is one the row's holders of now may be handed again. */
  async function forTheSame(profile: DocumentProfile, document: DocumentRow, pk: Readonly<Row>, now: Holding): Promise<boolean> {
    const holders = document.claim?.holders;
    for (const reading of now.readings) {
      const said = now.by.get(reading.key) ?? [];
      if (said.length === 0) continue;
      const then = holders?.by[reading.key];
      for (const one of said) {
        if (then !== undefined ? !keeps(then, one, holders!.salt) : !(await drawnForThen(profile, document, reading, pk, 'person' in one ? one.person : null, now.people))) return false;
      }
    }
    return true;
  }

  const keeps = (then: readonly string[], said: Said, salt: string): boolean => ('person' in said ? then.includes(kept(said, salt)) : then.some((one) => sameLink(one, kept(said, salt))));

  /**
   * Whether this person is among those a document was drawn for. The row may
   * write them otherwise than they are asked about, where its database takes
   * the two for one: then the row's own writing is what the document kept.
   */
  async function isAmong(then: readonly string[], salt: string, holder: string, connectionId: string, whose: (source: Source) => Promise<readonly Said[]>): Promise<boolean> {
    if (then.includes(hashed(salt, holder))) return true;
    const source = then.length === 0 ? null : await sourceOf(connectionId);
    if (source?.dialect !== 'mysql') return false;
    return (await whose(source)).some((said) => 'person' in said && isPerson(source.dialect, said.person, holder) && then.includes(hashed(salt, said.person)));
  }

  /**
   * THE QUESTION, for a row this resource shows this session now: was the
   * document drawn while it showed the row to this same person? And, with
   * `when`, while the row stood so?
   */
  async function drawnFor(input: { scope: CompiledScope; resource: CompiledResource; holder: unknown; profile: DocumentProfile; document: DocumentRow; when?: RecordFilter | null | undefined }): Promise<boolean> {
    const { scope, resource, profile, document } = input;
    if (document.entity === null) return false;
    const view = await views.viewFor(profile.connectionId);
    const reading = view === null ? null : readingOf(scope, resource, view);
    if (reading === null) return false;
    const holders = document.claim?.holders;
    // Asked of how the row stood THEN; whose it is now is asked without it.
    const drawn = (input.when ?? null) === null ? reading : readingOf(scope, resource, view!, input.when)!;
    const then = holders?.by[drawn.key];
    if ('person' in reading.end) {
      const holder = reading.end.person === null ? ANYONE : text(input.holder);
      if (holder === '') return false;
      if (then !== undefined) return await isAmong(then, holders!.salt, holder, profile.connectionId, async (source) => await sayings(source, reading, document.entity!.pk, new Map(), new Date()));
      return await drawnForThen(profile, document, drawn, document.entity.pk, holder, new Map());
    }
    const { people } = await readingsOn(profile, view!);
    if (then === undefined) return await drawnForThen(profile, document, drawn, document.entity.pk, null, people);
    const source = await sourceOf(profile.connectionId);
    if (source === null) return false;
    return (await sayings(source, reading, document.entity.pk, people, new Date())).some((said) => keeps(then, said, holders!.salt));
  }

  /**
   * The same question, for a document an email carries to a person: is it
   * theirs, by any way the app's customers read its row? Yes too where none
   * finds people in that table, or the row is nobody's.
   */
  async function mayBeSentTo(profile: DocumentProfile, document: DocumentRow, reader: { table: string; value: unknown }): Promise<boolean> {
    const source = await sourceOf(profile.connectionId);
    if (source === null || document.entity === null) return false;
    const { readings, people } = await readingsOn(profile, source.view);
    const holder = text(reader.value);
    let somebodys = false;
    for (const reading of readings) {
      if (!('person' in reading.end) || reading.end.person === null || reading.end.people !== reader.table) continue;
      const whose = await sayings(source, reading, document.entity.pk, people, new Date(), true);
      if (whose.length === 0) continue;
      somebodys = true;
      const then = document.claim?.holders?.by[reading.key];
      if (then !== undefined ? await isAmong(then, document.claim!.holders!.salt, holder, profile.connectionId, async () => whose) : await drawnForThen(profile, document, reading, document.entity.pk, holder, people)) return true;
    }
    return !somebodys;
  }

  /**
   * Whether a document was drawn for a person known by rows of theirs, whoever
   * its row belongs to now: by what it keeps, else by the log of its row and
   * of the parents that lead to them. `unknown`: neither says, or the row was
   * theirs and somebody else's. `readings`, kept over many documents: those of
   * each entry. `log`: whether the log may be asked, which costs a few reads.
   * `another`: the document prints a name they don't have, so the log is
   * believed only where it shows that their details were changed since.
   */
  async function drawnForPerson(
    profile: DocumentProfile | null,
    document: { id: string; connectionId: string; entity: { table: string; pk: Readonly<Row> }; claim: DocumentClaim | null; createdAt: number },
    person: readonly { table: string; key: string }[],
    { readings, log, another }: { readings: Map<string, Promise<readonly Reading[]>>; log: boolean; another: boolean },
  ): Promise<'theirs' | 'others' | 'unknown'> {
    const source = await sourceOf(document.connectionId);
    if (source === null) return 'unknown';
    const kept = document.claim?.holders;
    if (kept !== undefined && profile !== null) {
      let anothers = false;
      const known = readings.get(profile.id) ?? readingsOn(profile, source.view).then((all) => all.readings);
      readings.set(profile.id, known);
      for (const reading of await known) {
        if (!('person' in reading.end) || reading.end.person === null) continue;
        const { person: column, people } = reading.end;
        const last = reading.rungs.at(-1)!.table.id;
        // Only a way that ends at the key of their row: another may end at an address.
        const isKey = source.view.model.relations.some((relation) => relation.through === null && relation.from.tableId === last && relation.from.columns.length === 1 && relation.from.columns[0] === column && relation.to.tableId === people && isByKey(source.view, relation.to));
        const then = kept.by[reading.key] ?? [];
        const keys = person.filter((one) => one.table === people);
        if (!isKey || then.length === 0 || keys.length === 0) continue;
        if (keys.some((one) => then.includes(hashed(kept.salt, one.key)))) return 'theirs';
        anothers = true;
      }
      if (anothers) return 'others';
    }

    if (!log) return 'unknown';
    const since = document.createdAt;
    let base: ResolvedTable;
    try {
      base = source.view.table(document.entity.table);
    } catch {
      return 'unknown';
    }
    const ways = waysTo(source.view, base.id, new Set(person.map((one) => one.table)));
    if (ways.length === 0) return 'unknown';
    const [first] = await rowsBy(source, base, base.primaryKey.map((column) => [column, document.entity.pk[column]] as const), base.columns.keys(), null);
    if (first === undefined) return 'unknown';
    const changesHere = await changesOf(document.connectionId, base, first, since);
    const asks = new Map<string, Set<string>>();
    for (const step of ways.flat()) {
      asks.set(step.table, new Set([...(asks.get(step.table) ?? []), step.column]));
      asks.set(step.to, new Set([...(asks.get(step.to) ?? []), step.key]));
    }
    if (!changesHere.some(({ after }) => after?.['documentId'] === document.id) || (await manyChanged(document.connectionId, asks, since))) return 'unknown';
    const said = new Set<'theirs' | 'others'>();
    for (const way of ways) {
      let [row, changes]: [Row | undefined, Change[]] = [first, changesHere];
      for (const [at, step] of way.entries()) {
        if (row === undefined || changes.some(({ before, after }) => before === null && after === null)) return 'unknown';
        const now = row;
        if (changes.some((change) => change.at <= since + READ_MS && stood([change], now, step.column).moved)) return 'unknown';
        const { value } = stood(changes, now, step.column);
        if (text(value) === '') break;
        if (at === way.length - 1) {
          said.add(person.some((one) => one.table === step.to && one.key === text(value)) ? 'theirs' : 'others');
          break;
        }
        const parent = source.view.table(step.to);
        const above: Row[] = await rowsBy(source, parent, [[step.key, value]], parent.columns.keys(), null);
        row = above.length === 1 ? above[0] : undefined;
        changes = row === undefined ? [] : await changesOf(document.connectionId, parent, row, since);
      }
    }
    const [one] = said;
    if (one === undefined || said.size > 1) return 'unknown';
    if (one === 'others' || !another) return one;
    for (const theirs of person) {
      const table = source.view.table(theirs.table);
      if (table.primaryKey.length !== 1) continue;
      if ((await changesOf(document.connectionId, table, { [table.primaryKey[0]!]: theirs.key }, since)).some(({ before, after }) => before !== null && after !== null)) return 'theirs';
    }
    return 'unknown';
  }

  return { holding, stamp, forTheSame, drawnFor, drawnForPerson, mayBeSentTo };
}

export type DocumentHoldersAsk = ReturnType<typeof createDocumentHolders>;
