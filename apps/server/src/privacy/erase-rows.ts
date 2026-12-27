// SPDX-License-Identifier: MIT
/**
 * A PERSON'S ROWS IN THE APPS' OWN DATABASES, ERASED IN PLACE: what the
 * erasure finds and writes there (`erase.ts` runs it; `erase-meta.ts` does
 * Adminium's own stores).
 *
 * Found by the address, or by the rows that are theirs, as the search finds
 * them (`sources.ts`), but every row: the search keeps 2,000 rows a source for
 * the download, and an erasure that stopped there would leave the rest without
 * a word. An erasure gone on with finds nothing: it works through the list it
 * wrote down at its start ({@link rowsOnList}).
 *
 *  - THEIR OWN ROWS, on each people table an installed app declares: the
 *    fields that are theirs are emptied, and the row is kept, so every link
 *    to it stays whole (a deal, a quote, a sign-off still open). Theirs:
 *    the declared address, name, first name, language and consent column,
 *    the opt-out mark, every column the app marks (or the schema guesses)
 *    personal, the columns the app's own "delete my details" empties
 *    (`publicAccess[].forget`), and the stamps those columns set (who ticked
 *    the consent box, and when). Never a key, never a link, never a column
 *    another table's link points at. A companies table loses only the
 *    address that matched. Where the app's "delete my details" stamps when
 *    it happened, the erasure stamps it too, so its outbox reads them as
 *    forgotten (`outbox/forgotten.ts`).
 *  - THEIR COPIES on other tables (a quote's recipient, a signer, a booking
 *    taken by phone), row by row as `copy-rows.ts` finds them: the copies of
 *    theirs on the row, and, when nobody else is on it, every column marked
 *    personal (their own words on it). Nothing else on that row changes.
 *  - THEIR MAIL in each app's outbox: to their address, or linking one of
 *    their rows. Its address, the values kept for it and any wording written
 *    for it are emptied; one still waiting is skipped, with the same
 *    sentence a message to a person who deleted their details gets.
 *  - WHAT ADMINIUM WORKED OUT FROM THOSE FIELDS on the same row (a short name,
 *    a joined address) is worked out again from what is left ({@link workedOut}).
 *  - A table the app marks kept by law (`keep: {law}`) is left whole, their
 *    copies on it included: "What stays" lists it. The one exception is a copy
 *    declared `evenIfKept`, a detail the record does not need (the words
 *    printed on a line of their kept order, reached through the order).
 *    The preview counts these very rows: it reads what this file finds.
 *
 * The writes are the erasure's own: one UPDATE per row, as the system, in
 * one transaction per database. Not a staff save: a save would run under a
 * role's reach and row limits (and stop half-way), drop any value sent for
 * a strict stamp, fire the rules (which would mail, notify and copy the name
 * into their history again), follow copies into sent and locked rows, and
 * write the name into the audit log's before-image. None of that happens
 * here, and nothing is told to the consent log: the erasure deletes it.
 */
import { isTextKind, type Outbox } from '@adminium/manifest';
import { appOutboxesRepo, connectionTenantConfig, manifestsRepo, type MetaDb } from '@adminium/meta';
import type { Dialect } from '@adminium/engine';
import { sql, type Kysely } from 'kysely';

import type { ConnectionManager, SourceDatabase } from '../connections/manager.js';
import { formulasOf, tableRulesFor, type ColumnFormula, type ColumnStamp } from '../crud/column-rules.js';
import { evaluateAll, touchedFormulas } from '../crud/formulas.js';
import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import { bindWriteValue, sameValue } from '../crud/write-values.js';
import { loadSnapshotView } from '../data-io/snapshot-view.js';
import { rowKeyOf } from '../payments/payables.js';
import type { DeclaredPeopleTable } from '../people/declared.js';
import { peopleTablesOf } from '../people/tables-of.js';
import { forgetOf, forgetsOn, type TableForgets } from '../public-api/forgets-on.js';
import { chainedGroups, chainOf, chainParentKeys, inList, linkColumnsOf, phoneColumnsOf, phoneDigits, samePhone, theirCopyRows } from './copy-rows.js';
import type { CopyLink, PersonRowRef } from './erase-meta.js';
import { TEXT_NO_NUMBER } from '../outbox/text-words.js';
import { alreadyBlank, blankValue, columnFacts, erasedColumns, isErasedAddress, type ErasedRole } from './erase-values.js';
import type { PlannedRow } from './erase-plan.js';
import { gatherOthers, Others } from './others.js';
import { addressIs, NO_SECRETS, PRESENT, rowsByKey, sameRow, tableOf, targetOf, type RowTarget } from './reading.js';
import { keptTablesOf, namedOn, ownRowsOf, textsTo, type AppOnDatabase } from './sources.js';
import { inScope, type AppScope } from './scope.js';
import { again } from './again.js';
import { isAddress } from './values.js';
import type { Person } from './whose.js';

/** What the erasure does to one row. */
export interface ErasedRow {
  key: string;
  pk: Row;
  /** The row as found. */
  before: Row;
  /** The values written (already bound for the database). */
  values: Row;
  /** Every column of theirs on it, with what it is to them. */
  roles: ReadonlyMap<string, ErasedRole>;
  /** The columns emptied: the ones the audit log's and the removed-row history's images lose too. */
  columns: string[];
  /** A message still waiting: skipped, while it still waits. */
  skip?: Row;
}

/** The rows of one source (as the search names it: `people-crm-contacts`, `copy-crm-contacts-quotes`, `outbox-crm`). */
export interface ErasedSource {
  id: string;
  kind: 'people' | 'copy' | 'outbox';
  connectionId: string;
  table: ResolvedTable;
  app: string;
  ref: string;
  label: string;
  /** For a people source: the declared entry (consent, files, sign-ins read it). */
  entry?: DeclaredPeopleTable;
  /** For an outbox source: its status column (a waiting message is skipped only while it still waits). */
  status?: string;
  /** An add-on's rows of theirs that go whole (`holdsPeople: "delete"`): deleted, not emptied. */
  whole?: true;
  rows: ErasedRow[];
}

/** A column that may not be emptied (not null, and not text or yes/no): left, and counted. */
export interface LeftColumn {
  connectionId: string;
  table: string;
  column: string;
  rows: number;
  /** What a person calls the table and the column. */
  label?: string | undefined;
  columnLabel?: string | undefined;
}

export function leftColumn(connectionId: string, table: ResolvedTable, column: string, rows: number): LeftColumn {
  return { connectionId, table: table.id, column, rows, label: table.table.label ?? table.name, columnLabel: table.table.columns.find((one) => one.name === column)?.label ?? column };
}

export interface PersonRows {
  /** The rows that are somebody else's though the address stands on them (`others.ts`). */
  others?: Others;
  address: string;
  databases: {
    connectionId: string;
    db: Kysely<SourceDatabase>;
    dialect: Dialect;
    /** The connection's currency, for an amount worked out again at its places. */
    currency?: string | null;
    view: SnapshotView;
    sources: ErasedSource[];
    /** Chained copies, by the parent rows of theirs their rows link to: a row removed while it linked to one loses the copies too. */
    chainLinks?: CopyLink[];
  }[];
  left: LeftColumn[];
}

export interface EraseRowsDeps {
  meta: MetaDb;
  manager: Pick<ConnectionManager, 'data'>;
  /** "Erased person" in the install's language. */
  erasedName: string;
  now: () => number;
}

/** Whether a stamp is set by a change of one of these columns. */
function stampTouches(stamp: ColumnStamp, columns: ReadonlySet<string>): boolean {
  const triggers = Array.isArray(stamp.on) ? stamp.on : [stamp.on];
  return triggers.some((trigger) => {
    if (trigger === 'create') return false;
    if ('columns' in trigger) return trigger.columns.some((column) => columns.has(column));
    return columns.has(trigger.column);
  });
}

/** A person's own fields on a people row, each with what it is to them (see the header). */
export function ownColumns(view: SnapshotView, table: ResolvedTable, entry: DeclaredPeopleTable, forgets: TableForgets): Map<string, ErasedRole> {
  const out = new Map<string, ErasedRole>();
  const role = (column: string): ErasedRole => (column === entry.email || column === entry.signIn ? 'email' : column === entry.name || (entry.firstName !== null && typeof entry.firstName === 'object' && entry.firstName.column === column) ? 'name' : 'other');
  const add = (column: string | null | undefined) => {
    if (column !== null && column !== undefined && table.columns.has(column)) out.set(column, role(column));
  };
  add(entry.email);
  add(entry.signIn);
  if (entry.kind === 'people') {
    add(entry.name);
    if (entry.firstName !== null && typeof entry.firstName === 'object') add(entry.firstName.column);
    add(entry.language);
    add(entry.consent?.column);
    add(entry.optOutMark);
    for (const column of table.columns.values()) if (column.masked) add(column.name);
    for (const column of forgetOf(forgets, table.id)?.columns ?? []) add(column);
    // The stamps those columns set: who ticked the box and when go with the tick.
    const own = new Set(out.keys());
    for (const stamp of tableRulesFor({ view, table })?.stamps ?? []) if (stampTouches(stamp, own)) add(stamp.column);
  }
  const links = linkColumnsOf(view, table.id);
  const stamp = forgetOf(forgets, table.id)?.stamp;
  for (const column of [...out.keys()]) {
    const resolved = table.columns.get(column)!;
    if (resolved.isPrimaryKey || resolved.secret || links.has(column) || column === stamp) out.delete(column);
  }
  return out;
}

/** Every row of `table` matching any of `conditions` (no cap: an erasure leaves nobody behind). */
async function rowsWhere(db: Kysely<SourceDatabase>, table: ResolvedTable, conditions: ReturnType<typeof sql<boolean>>[]): Promise<Row[]> {
  if (conditions.length === 0) return [];
  return (await db
    .selectFrom(table.id as never)
    .selectAll()
    .where(sql<boolean>`(${sql.join(conditions, sql` or `)})`)
    .execute()) as Row[];
}

export const pkOf = (table: ResolvedTable, row: Row): Row => Object.fromEntries(table.primaryKey.map((column) => [column, row[column]]));

/** A row that goes whole: nothing is written to it. */
const wholeRow = (table: ResolvedTable, row: Row, columns: ReadonlyMap<string, ErasedRole>): ErasedRow => ({ key: rowKeyOf(table, row), pk: pkOf(table, row), before: row, values: {}, roles: columns, columns: [...columns.keys()] });

const FORMULAS = new WeakMap<ResolvedTable, ColumnFormula[]>();
export function formulasFor(table: ResolvedTable): ColumnFormula[] {
  const known = FORMULAS.get(table) ?? formulasOf(table.table);
  FORMULAS.set(table, known);
  return known;
}
export const isText = (table: ResolvedTable, column: string): boolean => ['text', 'varchar'].includes(table.columns.get(column)?.logicalType ?? '');

/**
 * The formulas of `row` that read a column of `values`, worked out again over
 * the row with those values on it: only those that say something else now,
 * bound for the database. One that is itself theirs is not filled again from
 * what stays, and a key (a unique column) gets no text two emptied rows would
 * share: both are emptied. Without the connection's currency, an amount at a
 * currency's places on a row that names none is left as it is.
 */
export function workedOut(table: ResolvedTable, row: Row, values: Row, theirs: ReadonlyMap<string, ErasedRole>, dialect: Dialect, currency?: string | null): Row {
  const out: Row = {};
  const known = (name: string): boolean => theirs.has(name) || !table.columns.has(name);
  const formulas = touchedFormulas(formulasFor(table), Object.keys(values)).filter((formula) => !known(formula.column));
  if (formulas.length === 0) return out;
  const currencyColumn = table.columns.has('currency') ? 'currency' : undefined;
  const now: Row = { ...row, ...values };
  const worked = evaluateAll(formulas, now, currencyColumn, currency ?? null);
  for (const { column, scale } of formulas) {
    if (scale === 'currency' && currency === undefined && (currencyColumn === undefined || (now[currencyColumn] ?? null) === null)) continue;
    const facts = columnFacts(table, column);
    if (facts === null || facts.generated) continue;
    let value: unknown = worked[column] ?? null;
    if (facts.unique || (value === null && !facts.nullable)) {
      if (alreadyBlank(row[column], facts, 'other', '')) continue;
      const blank = blankValue(facts, 'other', dialect, '');
      if ('left' in blank) continue;
      value = blank.value;
    }
    if (!sameValue(row[column], value)) out[column] = value === null ? null : bindWriteValue(table.columns.get(column)!, value, dialect);
  }
  return out;
}

/** Columns that go, with every text worked out from them: it says what they said, so the log's images lose it too. */
export const withTold = (table: ResolvedTable, columns: readonly string[]): string[] => [...new Set([...columns, ...touchedFormulas(formulasFor(table), columns).flatMap(({ column }) => (isText(table, column) ? [column] : []))])];

/** `values` without what {@link workedOut} put there. */
export function notWorkedOut(table: ResolvedTable, values: Row, theirs: ReadonlyMap<string, ErasedRole>): Row {
  const made = new Set(formulasFor(table).map(({ column }) => column));
  return Object.fromEntries(Object.entries(values).filter(([column]) => theirs.has(column) || !made.has(column)));
}

/**
 * The values one row gets: each column as the rule says (`erase-values.ts`),
 * bound for the database; a column already empty is not written.
 *
 * A column that hears what an add-on answers (a posting's `hears`) would be
 * filled again by the next answer. So the row lets go of the receipt answers
 * find it by, also when nothing was answered yet: it is told nothing more.
 */
export function blankRow(table: ResolvedTable, row: Row, columns: ReadonlyMap<string, ErasedRole>, dialect: Dialect, erasedName: string, left: Map<string, number>, currency?: string | null): { values: Row; columns: string[] } {
  const values: Row = {};
  // Which columns go is `erasedColumns`'s to say: the search lists a copy row's files by the same answer.
  const written = erasedColumns(table, row, columns, erasedName);
  for (const [column, role] of columns) {
    const facts = columnFacts(table, column);
    if (facts === null || alreadyBlank(row[column], facts, role, erasedName)) continue;
    const blank = blankValue(facts, role, dialect, erasedName, row[column]);
    if ('left' in blank) {
      left.set(column, (left.get(column) ?? 0) + 1);
      continue;
    }
    values[column] = blank.value === null ? null : bindWriteValue(table.columns.get(column)!, blank.value, dialect);
  }
  for (const posting of table.table?.postings ?? []) {
    if (posting.receipt === undefined || (row[posting.receipt] ?? null) === null) continue;
    if (Object.keys(posting.hears ?? {}).some((column) => columns.has(column))) values[posting.receipt] = null;
  }
  Object.assign(values, workedOut(table, row, values, columns, dialect, currency));
  return { values, columns: withTold(table, written) };
}

/** One database as the erasure reads it: its view, its apps, what they declare, and how a row of each kind is emptied. */
async function databaseOf(deps: EraseRowsDeps, connectionId: string, apps: readonly AppOnDatabase[], scoped: boolean) {
  const { meta } = deps;
  let view: SnapshotView;
  try {
    view = await loadSnapshotView(meta, connectionId, { forPrivacy: true });
  } catch {
    return null;
  }
  const declared = (await peopleTablesOf(meta).all(connectionId, view.model)).filter((entry) => !scoped || apps.some((app) => app.appKey === entry.appKey));
  const outboxes: { app: string; definition: Outbox; table: ResolvedTable }[] = [];
  for (const one of await appOutboxesRepo(meta).list()) {
    if (one.connectionId !== connectionId || !apps.some((app) => app.appKey === one.appKey)) continue;
    try {
      const definition = JSON.parse(one.definition) as Outbox;
      const table = tableOf(view, definition.table);
      if (table !== null && table.primaryKey.length > 0) outboxes.push({ app: one.appKey, definition, table });
    } catch {
      continue;
    }
  }
  if (declared.length === 0 && outboxes.length === 0) return null;
  const { db, dialect } = await deps.manager.data(connectionId);
  const forgets = await forgetsOn(meta, connectionId);
  const currency = (await connectionTenantConfig(meta, connectionId))?.currency ?? null;
  const left = new Map<string, Map<string, number>>();
  /** One row with what the erasure writes to it: `columns`, each with what it is to the person. */
  const erased = (table: ResolvedTable, row: Row, columns: ReadonlyMap<string, ErasedRole>): ErasedRow => {
    let held = left.get(table.id);
    if (held === undefined) left.set(table.id, (held = new Map()));
    return { key: rowKeyOf(table, row), pk: pkOf(table, row), before: row, roles: columns, ...blankRow(table, row, columns, dialect, deps.erasedName, held, currency) };
  };
  /** A row of their own: as "delete my details" says when, so their outbox reads them as forgotten from now on. */
  const ownRow = (entry: DeclaredPeopleTable, table: ResolvedTable, row: Row, columns: ReadonlyMap<string, ErasedRole>): ErasedRow => {
    const out = erased(table, row, columns);
    const stamp = entry.kind === 'people' ? forgetOf(forgets, table.id)?.stamp : undefined;
    const stampColumn = stamp === undefined ? undefined : table.columns.get(stamp);
    if (stampColumn !== undefined && (row[stampColumn.name] === null || row[stampColumn.name] === undefined)) out.values[stampColumn.name] = bindWriteValue(stampColumn, new Date(deps.now()).toISOString(), dialect);
    return out;
  };
  /** A mail or a text to them: one still waiting is skipped, as a message to a person who deleted their details is (`outbox/forgotten.ts`). */
  const mailRow = ({ definition, table }: (typeof outboxes)[number], row: Row, columns: ReadonlyMap<string, ErasedRole>): ErasedRow => {
    const out = erased(table, row, columns);
    const cols = definition.columns;
    if (row[cols.status] === 'queued') {
      const reason = cols.skipReason === undefined ? undefined : table.table.columns.find((column) => column.name === cols.skipReason);
      const skip: Row = { [cols.status]: 'skipped' };
      if (cols.error !== undefined) skip[cols.error] = isTextKind(definition, String(row[cols.kind] ?? '')) ? TEXT_NO_NUMBER : 'No email on file';
      if (reason !== undefined && (reason.logicalType !== 'enum' || (view.model.enums ?? []).some((one) => one.id === reason.enumRef && one.values.includes('no-longer-needed')))) skip[cols.skipReason!] = 'no-longer-needed';
      out.skip = skip;
    }
    return out;
  };
  /** A chained copy's row removed while its parent was theirs (an order line taken off their order) is theirs too. */
  const chainsFrom = async (entry: DeclaredPeopleTable, owner: ResolvedTable, pks: readonly unknown[]): Promise<CopyLink[]> => {
    const out: CopyLink[] = [];
    for (const copies of pks.length === 0 ? [] : chainedGroups(entry.copies)) {
      const steps = chainOf(view, copies[0]!.path!, owner.id, (id) => tableOf(view, id));
      if (steps === null || steps.length < 2) continue;
      const parentKeys = (await chainParentKeys(db, steps, pks)).map((key) => String(key));
      if (parentKeys.length > 0) out.push({ connectionId, copyTable: steps[0]!.table.id, via: steps[0]!.column, columns: withTold(steps[0]!.table, copies.map((copy) => copy.column)), parentTable: steps[0]!.to.id, parentKeys });
    }
    return out;
  };
  const leftColumns = (): LeftColumn[] =>
    [...left].flatMap(([id, columns]) => {
      const table = tableOf(view, id);
      return [...columns].map(([column, rows]) => (table === null ? { connectionId, table: id, column, rows } : leftColumn(connectionId, table, column, rows)));
    });
  return { view, db, dialect, currency, declared, outboxes, forgets, erased, ownRow, mailRow, chainsFrom, leftColumns };
}

/** The apps of the scope (`scope.ts`) that still hold their tables, by database, as the search reads them. */
export async function appsByDatabase(meta: MetaDb, scope: AppScope | undefined): Promise<Map<string, AppOnDatabase[]>> {
  const out = new Map<string, AppOnDatabase[]>();
  for (const entry of await manifestsRepo(meta, NO_SECRETS).list('app')) {
    const { connectionId } = entry.row;
    if (connectionId === null || !PRESENT.has(entry.row.status) || !inScope(scope, entry.row.id)) continue;
    out.set(connectionId, [...(out.get(connectionId) ?? []), { appKey: entry.row.manifestKey, document: entry.document as AppOnDatabase['document'] }]);
  }
  return new Map([...out].sort(([a], [b]) => (a < b ? -1 : 1)));
}

/** Everything of a person in the apps' own databases, with what each row gets (nothing is written). `linksOnly`: beside the rows named, only what links to them. */
export async function findPersonRows(deps: EraseRowsDeps, person: Person, scope?: AppScope, linksOnly?: true): Promise<PersonRows> {
  const { meta } = deps;
  const { address, rows: named, except, known, phone } = person;
  const out: PersonRows = { address, databases: [], left: [] };
  const others = new Others();
  for (const [connectionId, apps] of await appsByDatabase(meta, scope)) {
    if (address === '' && phone === undefined && !named.some((one) => one.connectionId === connectionId)) continue;
    const here = await databaseOf(deps, connectionId, apps, scope !== undefined && scope !== null);
    if (here === null) continue;
    const { view, db, dialect, currency, declared } = here;
    const kept = await keptTablesOf(meta, connectionId, apps, view);
    await gatherOthers(others, { meta, connectionId, db, view, declared, except });
    const sources: ErasedSource[] = [];
    const chainLinks: CopyLink[] = [];
    /** Their rows' key values, per people table: what a copy's link and an outbox's recipient point at. */
    const keysOf = new Map<string, unknown[]>();
    /** Their rows as found, per people table: their phone numbers are read from them. */
    const rowsOf = new Map<string, Row[]>();

    // ── their own rows ───────────────────────────────────────────────────────
    for (const entry of declared) {
      const table = tableOf(view, entry.table);
      if (table === null || table.primaryKey.length === 0) continue;
      const rows = await ownRowsOf(db, { connectionId, entry, table, address, named, except });
      if (rows.length === 0) continue;
      if (table.primaryKey.length === 1) keysOf.set(table.id, [...(keysOf.get(table.id) ?? []), ...rows.map((row) => row[table.primaryKey[0]!])]);
      rowsOf.set(table.id, [...(rowsOf.get(table.id) ?? []), ...rows]);
      // A table the law keeps stays whole ("What stays" lists it).
      if (kept.has(table.id)) continue;
      const columns = ownColumns(view, table, entry, here.forgets);
      sources.push({ id: `people-${entry.appKey}-${entry.ref}`, kind: 'people', connectionId, table, app: entry.appKey, ref: entry.ref, label: table.table.label ?? table.name, entry, rows: rows.map((row) => here.ownRow(entry, table, row, columns)) });
    }

    // ── their copies on other tables (`copy-rows.ts` says which rows, and which columns) ──
    for (const entry of declared) {
      const owner = tableOf(view, entry.table);
      const pks = owner === null ? [] : (keysOf.get(owner.id) ?? []);
      const ownRows = owner === null ? [] : (rowsOf.get(owner.id) ?? []);
      const copyTables = await theirCopyRows({ db, view, shared: { meta, connectionId }, others: (table, key) => others.has(connectionId, table, key), copies: entry.copies, posted: entry.posted, address, pks, ownRows, ownTable: owner, ownPhone: entry.phone, tableOf: (id) => tableOf(view, id), ...(linksOnly === true ? { linksOnly } : { named: namedOn(view, connectionId, named), known }), removed: (link) => chainLinks.push({ connectionId, ...link }) });
      for (const { table, copies: found, rows: all, whole } of copyTables) {
        // On somebody else's row the address is for letters: only a link to one of theirs makes it theirs too.
        const rows = all.filter((theirs) => theirs.links.length > 0 || theirs.tied === true || !others.has(connectionId, table.id, theirs.key));
        // A table the law keeps stays whole, their copies on it included, but for a copy the record does not need.
        const onKept = kept.has(table.id);
        const copies = onKept ? found.filter((copy) => copy.evenIfKept === true) : found;
        if (copies.length === 0) continue;
        const spared = new Set(copies.map((copy) => copy.column));
        const source: ErasedSource = { id: `copy-${entry.appKey}-${entry.ref}-${copies[0]!.ref}`, kind: 'copy', connectionId, table, app: entry.appKey, ref: copies[0]!.ref, label: table.table.label ?? table.name, ...(whole === true ? { whole } : {}), rows: [] };
        for (const theirs of rows) {
          const columns = onKept ? new Map([...theirs.columns].filter(([column]) => spared.has(column))) : theirs.columns;
          if (columns.size > 0) source.rows.push(whole === true ? wholeRow(table, theirs.row, columns) : here.erased(table, theirs.row, columns));
        }
        if (source.rows.length > 0) sources.push(source);
      }
      if (owner !== null) chainLinks.push(...(await here.chainsFrom(entry, owner, pks)));
    }

    // ── their mail in the apps' outboxes ─────────────────────────────────────
    for (const box of here.outboxes) {
      const { definition, table } = box;
      if (kept.has(table.id)) continue;
      const cols = definition.columns;
      const recipients = tableOf(view, definition.recipient.table);
      const pks = recipients === null ? [] : (keysOf.get(recipients.id) ?? []);
      const linked = new Set(pks.map(String));
      const elses = (row: Row): boolean => others.has(connectionId, recipients?.id, row[definition.recipient.via]);
      const rows = (await rowsWhere(db, table, [...(address === '' ? [] : [addressIs(cols.to, address)]), ...(pks.length > 0 ? inList(definition.recipient.via, pks) : [])])).filter((row) => linked.has(String(row[definition.recipient.via])) || (isAddress(row[cols.to], address) && !elses(row)));
      // A text's row holds the number in `to`.
      rows.push(...(await textsTo(db, table, definition, phone, rows, elses)));
      if (rows.length === 0) continue;
      const columns = new Map<string, ErasedRole>([[cols.to, 'email']]);
      for (const column of [cols.was, cols.subjectOverride, cols.bodyOverride]) if (column !== undefined && table.columns.has(column)) columns.set(column, 'other');
      sources.push({ id: `outbox-${box.app}`, kind: 'outbox', connectionId, table, app: box.app, ref: 'outbox', label: table.table.label ?? table.name, status: cols.status, rows: rows.map((row) => here.mailRow(box, row, columns)) });
    }

    out.left.push(...here.leftColumns());
    if (sources.length > 0) out.databases.push({ connectionId, db, dialect, currency, view, sources, chainLinks });
  }
  out.others = others;
  return out;
}

/** Each declared copy kept through a link to one of their rows: a removed copy of it is theirs too. */
export function copyLinks(rows: Pick<PersonRows, 'databases'>): CopyLink[] {
  const out: CopyLink[] = [];
  for (const database of rows.databases) {
    for (const source of database.sources) {
      if (source.kind !== 'people' || source.entry === undefined) continue;
      const parentKeys = source.rows.map((row) => row.key);
      const byLink = new Map<string, { table: string; via: string; columns: string[] }>();
      for (const copy of source.entry.copies) {
        if (copy.via === null) continue;
        const id = `${copy.table}\u0000${copy.via}`;
        const held = byLink.get(id) ?? { table: copy.table, via: copy.via, columns: [] };
        held.columns.push(copy.column);
        byLink.set(id, held);
      }
      for (const link of byLink.values()) {
        const table = tableOf(database.view, link.table);
        out.push({ connectionId: source.connectionId, copyTable: link.table, via: link.via, columns: table === null ? link.columns : withTold(table, link.columns), parentTable: source.table.id, parentKeys });
      }
    }
    // A copy reached through a parent of theirs: removed while it linked to that parent (an order line off their order).
    out.push(...(database.chainLinks ?? []));
  }
  return out;
}

/** The rows found, as the plan keeps them: the names, addresses and numbers on each, and nothing else of it. */
export const plannedRows = (rows: PersonRows): PlannedRow[] =>
  rows.databases.flatMap((database) =>
    database.sources.flatMap((source) =>
      source.rows.map((row): PlannedRow => {
        const said = ['name', 'email', ...[...row.roles].flatMap(([column, role]) => (role === 'name' || role === 'email' ? [column] : [])), ...phoneColumnsOf(source.table, source.entry?.phone).filter((column) => row.roles.has(column))];
        return {
          connectionId: source.connectionId,
          table: source.table.id,
          key: row.key,
          kind: source.kind,
          ...(source.whole === true ? { whole: true as const } : {}),
          source: source.id,
          app: source.app,
          ref: source.ref,
          columns: Object.fromEntries(row.roles),
          before: Object.fromEntries(said.flatMap((column) => (typeof row.before[column] === 'string' ? [[column, row.before[column]]] : []))),
        };
      }),
    ),
  );

/** A row somebody was given since the list was written: it says somebody else's address now. */
export interface GivenRow extends RowTarget {
  app: string;
  label: string;
  name: string | null;
}

/**
 * Whether a row on the list is somebody else's by now: an address on it is
 * another one; or it had none, and its number or its name is another one.
 * `tied`: it still links to a row of theirs, so it is theirs whatever it says.
 */
function isGiven(listed: PlannedRow, row: Row, { table, phones, erasedName, tied }: { table: ResolvedTable; phones: readonly string[]; erasedName: string; tied: boolean }): boolean {
  const now = (column: string): string => (typeof row[column] === 'string' && !isErasedAddress(row[column] as string) ? (row[column] as string).trim().toLowerCase() : '');
  const was = (column: string): string => (listed.before[column] ?? '').trim().toLowerCase();
  const columns = (role: ErasedRole): string[] => Object.entries(listed.columns).flatMap(([column, is]) => (is === role ? [column] : []));
  const addresses = columns('email').filter((column) => now(column) !== '' && now(column) !== was(column));
  if (addresses.some((column) => was(column) !== '')) return true;
  if (columns('email').some((column) => was(column) !== '') || (tied && addresses.length === 0)) return false;
  const isBlank = (column: string): boolean => {
    const facts = columnFacts(table, column);
    return facts === null || alreadyBlank(row[column], facts, 'name', erasedName);
  };
  if (columns('name').some((column) => was(column) !== '' && now(column) !== '' && now(column) !== was(column) && !isBlank(column))) return true;
  const digits = (values: readonly unknown[]): string[] => values.map(phoneDigits).filter((one): one is string => one !== null);
  const [had, has] = [digits(phones.map((column) => listed.before[column])), digits(phones.map((column) => row[column]))];
  return had.length > 0 && has.length > 0 && !has.some((one) => had.some((other) => samePhone(one, other)));
}

/**
 * THE ROWS AN ERASURE WROTE DOWN BEFORE ITS FIRST CHANGE, read again by their
 * keys: what an erasure gone on with works through. Nothing is looked for by
 * an address, so a row that came since is not among them; one given to
 * somebody else since is named, and left. `tied`: the ones that still link to
 * a row of theirs.
 */
export async function rowsOnList(deps: EraseRowsDeps, list: readonly PlannedRow[], scope?: AppScope, tied: readonly RowTarget[] = []): Promise<PersonRows & { given: GivenRow[] }> {
  const out: PersonRows & { given: GivenRow[] } = { address: '', databases: [], left: [], others: new Others(), given: [] };
  for (const [connectionId, apps] of await appsByDatabase(deps.meta, scope)) {
    const listed = list.filter((row) => row.connectionId === connectionId);
    const here = listed.length === 0 ? null : await databaseOf(deps, connectionId, apps, scope !== undefined && scope !== null);
    if (here === null) continue;
    const { view, db, dialect, currency, declared } = here;
    const sources = new Map<string, ErasedSource>();
    for (const one of listed) {
      const table = tableOf(view, one.table);
      const entry = one.kind === 'people' ? declared.find((candidate) => candidate.appKey === one.app && candidate.ref === one.ref) : undefined;
      const box = one.kind === 'outbox' ? here.outboxes.find((candidate) => candidate.app === one.app && candidate.table.id === table?.id) : undefined;
      if (table === null || (one.kind === 'people' && entry === undefined) || (one.kind === 'outbox' && box === undefined)) continue;
      // A sole trader's company row goes by the add-on that found them, whatever the apps.
      if (scope !== undefined && scope !== null && one.ref !== 'sole-trader' && !apps.some((app) => app.appKey === one.app)) continue;
      const row = (await rowsByKey(db, table, one.key))[0];
      if (row === undefined) continue;
      const label = table.table.label ?? table.name;
      if (one.kind !== 'outbox' && isGiven(one, row, { table, phones: phoneColumnsOf(table, entry?.phone), erasedName: deps.erasedName, tied: tied.some((other) => sameRow(other, targetOf(one))) })) {
        const name = Object.entries(one.columns).find(([, role]) => role === 'name')?.[0];
        out.given.push({ connectionId, table: table.id, key: one.key, app: one.app, label, name: name === undefined || typeof row[name] !== 'string' || table.table.readLog !== undefined ? null : (row[name] as string) });
        continue;
      }
      const columns = new Map(Object.entries(one.columns).filter(([column]) => table.columns.has(column)));
      const erased = entry !== undefined ? here.ownRow(entry, table, row, columns) : box !== undefined ? here.mailRow(box, row, columns) : one.whole === true ? wholeRow(table, row, columns) : here.erased(table, row, columns);
      const id = `${one.source}\u0000${table.id}\u0000${String(one.whole === true)}`;
      const source = sources.get(id) ?? { id: one.source, kind: one.kind, connectionId, table, app: one.app, ref: one.ref, label, ...(entry === undefined ? {} : { entry }), ...(box === undefined ? {} : { status: box.definition.columns.status }), ...(one.whole === true ? { whole: true as const } : {}), rows: [] };
      sources.set(id, source);
      source.rows.push(erased);
    }
    const chainLinks: CopyLink[] = [];
    for (const source of sources.values()) if (source.entry !== undefined && source.table.primaryKey.length === 1) chainLinks.push(...(await here.chainsFrom(source.entry, source.table, source.rows.map((row) => row.before[source.table.primaryKey[0]!]))));
    out.left.push(...here.leftColumns());
    if (sources.size > 0) out.databases.push({ connectionId, db, dialect, currency, view, sources: [...sources.values()], chainLinks });
  }
  return out;
}

/** What one row is written: where a formula reads what goes, worked out over the row as it stands now, not as the search found it. */
async function valuesNow(trx: Kysely<SourceDatabase>, { dialect, currency }: PersonRows['databases'][number], { table }: ErasedSource, row: ErasedRow): Promise<Row> {
  const theirs = notWorkedOut(table, row.values, row.roles);
  if (touchedFormulas(formulasFor(table), Object.keys(theirs)).length === 0) return row.values;
  let query = trx.selectFrom(table.id as never).selectAll();
  for (const [column, value] of Object.entries(row.pk)) query = query.where(sql.ref(column), '=', value as never);
  if (dialect !== 'sqlite') query = query.forUpdate();
  const now = (await query.executeTakeFirst()) as Row | undefined;
  return now === undefined ? theirs : { ...theirs, ...workedOut(table, now, theirs, row.roles, dialect, currency) };
}

/** Writes what `findPersonRows` found: one UPDATE a row (a DELETE where it goes whole), one transaction a database. Answers the rows changed per source. */
export async function writePersonRows(found: PersonRows): Promise<Record<string, number>> {
  const counts: Record<string, number> = {};
  for (const database of found.databases) {
    // Counted once it stands: a transaction the database gave up is run again whole.
    await again(() => database.db.transaction().execute(async (trx) => {
      for (const source of database.sources) {
        for (const row of source.rows) {
          if (source.whole === true) {
            let gone = trx.deleteFrom(source.table.id as never);
            for (const [column, value] of Object.entries(row.pk)) gone = gone.where(sql.ref(column), '=', value as never);
            await gone.execute();
            continue;
          }
          const values = await valuesNow(trx, database, source, row);
          if (Object.keys(values).length > 0) {
            let update = trx.updateTable(source.table.id as never).set(values as never);
            for (const [column, value] of Object.entries(row.pk)) update = update.where(sql.ref(column), '=', value as never);
            await update.execute();
          }
          if (row.skip !== undefined) {
            const status = source.status;
            // Only while it still waits: a message the sender took meanwhile keeps what the sender wrote.
            let skip = trx.updateTable(source.table.id as never).set(row.skip as never);
            for (const [column, value] of Object.entries(row.pk)) skip = skip.where(sql.ref(column), '=', value as never);
            if (status !== undefined) skip = skip.where(sql.ref(status), '=', 'queued' as never);
            await skip.execute();
          }
        }
      }
    }));
    for (const source of database.sources) counts[source.id] = (counts[source.id] ?? 0) + source.rows.length;
  }
  return counts;
}

/** The numbers on their own rows, each with the row it is on. A row with no number is listed too: its log rows are still theirs. */
export function textTargets(rows: PersonRows): { phone: unknown; person: { connectionId: string; table: string; key: string } }[] {
  const out: { phone: unknown; person: { connectionId: string; table: string; key: string } }[] = [];
  for (const database of rows.databases) {
    for (const source of database.sources) {
      if (source.kind !== 'people') continue;
      const columns = phoneColumnsOf(source.table, source.entry?.phone);
      for (const row of source.rows) {
        const person = { connectionId: source.connectionId, table: source.table.id, key: row.key };
        const held = columns.map((column) => row.before[column]).filter((value) => value !== null && value !== undefined && String(value).trim() !== '');
        if (held.length === 0) out.push({ phone: null, person });
        for (const phone of held) out.push({ phone, person });
      }
    }
  }
  return out;
}

/** Their own rows, as Adminium's stores find a row (by the table's id or its name). */
export function peopleRefs(rows: PersonRows): PersonRowRef[] {
  return rows.databases.flatMap((database) =>
    database.sources.filter((source) => source.kind === 'people').flatMap((source) => source.rows.map((row) => ({ connectionId: source.connectionId, table: source.table.id, tableName: source.table.name, key: row.key }))),
  );
}
