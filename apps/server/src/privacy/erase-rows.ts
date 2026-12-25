// SPDX-License-Identifier: MIT
/**
 * A PERSON'S ROWS IN THE APPS' OWN DATABASES, ERASED IN PLACE: what the
 * erasure finds and writes there (`erase.ts` runs it; `erase-meta.ts` does
 * Adminium's own stores).
 *
 * Found by the address, as the search finds them (`sources.ts`), but every
 * row: the search keeps 2,000 rows a source for the download, and an
 * erasure that stopped there would leave the rest without a word.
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
import { isTextKind, type KeptByLawReason, type Outbox } from '@adminium/manifest';
import { appOutboxesRepo, manifestsRepo, type MetaDb } from '@adminium/meta';
import type { Dialect } from '@adminium/engine';
import { sql, type Kysely } from 'kysely';

import type { ConnectionManager, SourceDatabase } from '../connections/manager.js';
import { tableRulesFor, type ColumnStamp } from '../crud/column-rules.js';
import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import { bindWriteValue } from '../crud/write-values.js';
import { loadSnapshotView } from '../data-io/snapshot-view.js';
import { rowKeyOf } from '../payments/payables.js';
import { parsePhone } from '../phone/index.js';
import { addressColumnsOf, type DeclaredPeopleTable } from '../people/declared.js';
import { peopleTablesOf } from '../people/tables-of.js';
import { forgetOf, forgetsOn, type TableForgets } from '../public-api/forgets-on.js';
import { findRowsByPhone } from '../sms/consent/find-rows.js';
import { chainedGroups, chainOf, chainParentKeys, inList, linkColumnsOf, phoneColumnsOf, theirCopyRows } from './copy-rows.js';
import type { CopyLink } from './erase-meta.js';
import { TEXT_NO_NUMBER } from '../outbox/text-words.js';
import { alreadyBlank, blankValue, columnFacts, erasedColumns, type ErasedRole } from './erase-values.js';
import { gatherOthers, Others } from './others.js';
import { addressIs, keptTablesOf, NO_SECRETS, ownRowsOf, PRESENT, tableOf, type AppOnDatabase } from './sources.js';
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
  /** For a copy source: each copy column and the link it is kept through (a chain's links joined by dots). */
  copies?: { column: string; via: string | null }[];
  /** For an outbox source: its status column (a waiting message is skipped only while it still waits). */
  status?: string;
  /**
   * Found by the number alone on a row that names someone by address: a shared
   * number does not make the row theirs, so the number goes and nothing else,
   * and nothing is followed from this row (its chats, its other copies).
   */
  numberOnly?: true;
  rows: ErasedRow[];
}

/** A column that may not be emptied (not null, and not text or yes/no): left, and counted. */
export interface LeftColumn {
  connectionId: string;
  table: string;
  column: string;
  rows: number;
}

/** An erasure by phone: the exact number, and the country its local spellings are read in. */
export interface PhoneTarget {
  e164: string;
  country: string | null;
}

/** A table the law keeps that holds this number: left whole, and listed under what stays. */
export interface KeptPhoneRows {
  connectionId: string;
  table: string;
  app: string;
  label: string;
  reason: KeptByLawReason;
  count: number;
}

export interface PersonRows {
  /** The rows that are somebody else's though the address stands on them (`others.ts`). */
  others?: Others;
  address: string;
  databases: {
    connectionId: string;
    db: Kysely<SourceDatabase>;
    dialect: Dialect;
    view: SnapshotView;
    sources: ErasedSource[];
    /** Chained copies, by the parent rows of theirs their rows link to: a row removed while it linked to one loses the copies too. */
    chainLinks?: CopyLink[];
  }[];
  left: LeftColumn[];
  /** An erasure by phone: rows of a table the law keeps. */
  keptByPhone?: KeptPhoneRows[];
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
function ownColumns(view: SnapshotView, table: ResolvedTable, entry: DeclaredPeopleTable, forgets: TableForgets): Map<string, ErasedRole> {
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

/** The rows holding exactly this number in one of `columns`, each with the columns that hold it. */
async function rowsHoldingNumber(db: Kysely<SourceDatabase>, table: ResolvedTable, columns: readonly string[], phone: PhoneTarget): Promise<{ row: Row; columns: string[] }[]> {
  const keys = new Map<string, Row>();
  for (const column of columns) {
    for (const pk of await findRowsByPhone({ db, table, column, e164: phone.e164, country: phone.country })) keys.set(rowKeyOf(table, pk), pk);
  }
  const out: { row: Row; columns: string[] }[] = [];
  const wanted = [...keys.values()];
  for (let at = 0; at < wanted.length; at += 200) {
    const conditions = wanted.slice(at, at + 200).map((pk) => sql<boolean>`(${sql.join(table.primaryKey.map((column) => sql<boolean>`${sql.ref(column)} = ${pk[column] as never}`), sql` and `)})`);
    for (const row of await rowsWhere(db, table, conditions)) {
      const holding = columns.filter((column) => {
        const read = parsePhone(row[column], phone.country);
        return read.ok && read.e164 === phone.e164;
      });
      if (holding.length > 0) out.push({ row, columns: holding });
    }
  }
  return out;
}

const isFilled = (value: unknown): boolean => value !== null && value !== undefined && String(value).trim() !== '';

export const pkOf = (table: ResolvedTable, row: Row): Row => Object.fromEntries(table.primaryKey.map((column) => [column, row[column]]));

/**
 * The values one row gets: each column as the rule says (`erase-values.ts`),
 * bound for the database; a column already empty is not written.
 *
 * A column that hears what an add-on answers (a posting's `hears`) would be
 * filled again by the next answer. So the row lets go of the receipt answers
 * find it by, also when nothing was answered yet: it is told nothing more.
 */
export function blankRow(table: ResolvedTable, row: Row, columns: ReadonlyMap<string, ErasedRole>, dialect: Dialect, erasedName: string, left: Map<string, number>): { values: Row; columns: string[] } {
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
  return { values, columns: written };
}

/** Everything of a person in the apps' own databases, with what each row gets (nothing is written). */
export async function findPersonRows(deps: EraseRowsDeps, person: Person, scope?: AppScope, phone?: PhoneTarget): Promise<PersonRows> {
  const { meta } = deps;
  const { address, rows: named, except } = person;
  const out: PersonRows = { address, databases: [], left: [], ...(phone === undefined ? {} : { keptByPhone: [] }) };
  const others = new Others();
  // Only the apps of the scope (`scope.ts`), as the search reads them.
  const installed = (await manifestsRepo(meta, NO_SECRETS).list('app')).filter((entry) => entry.row.connectionId !== null && PRESENT.has(entry.row.status) && inScope(scope, entry.row.id));
  const outboxes = await appOutboxesRepo(meta).list();
  const connections = [...new Set(installed.map((entry) => entry.row.connectionId as string))].sort();

  for (const connectionId of connections) {
    if (address === '' && phone === undefined && !named.some((one) => one.connectionId === connectionId)) continue;
    let view: SnapshotView;
    try {
      view = await loadSnapshotView(meta, connectionId, { forPrivacy: true });
    } catch {
      continue;
    }
    const apps: AppOnDatabase[] = installed.filter((entry) => entry.row.connectionId === connectionId).map((entry) => ({ appKey: entry.row.manifestKey, document: entry.document as AppOnDatabase['document'] }));
    const declared = (await peopleTablesOf(meta).all(connectionId, view.model)).filter((entry) => scope === undefined || scope === null || apps.some((app) => app.appKey === entry.appKey));
    const ownOutboxes = outboxes.filter((one) => one.connectionId === connectionId && apps.some((app) => app.appKey === one.appKey));
    if (declared.length === 0 && ownOutboxes.length === 0) continue;
    const { db, dialect } = await deps.manager.data(connectionId);
    const kept = await keptTablesOf(meta, connectionId, apps, view);
    const forgets = await forgetsOn(meta, connectionId);
    await gatherOthers(others, { connectionId, db, view, declared, except });
    const sources: ErasedSource[] = [];
    const chainLinks: CopyLink[] = [];
    const left = new Map<string, Map<string, number>>();
    const leftOf = (table: ResolvedTable) => {
      let held = left.get(table.id);
      if (held === undefined) left.set(table.id, (held = new Map()));
      return held;
    };
    /** Their rows' key values, per people table: what a copy's link and an outbox's recipient point at. */
    const keysOf = new Map<string, unknown[]>();
    /** Their rows as found, per people table: their phone numbers are read from them. */
    const rowsOf = new Map<string, Row[]>();

    // ── their own rows ───────────────────────────────────────────────────────
    for (const entry of declared) {
      const table = tableOf(view, entry.table);
      if (table === null || table.primaryKey.length === 0) continue;
      // By the address; by phone, a person's row is one that holds the number and names no address.
      const theirAddress = addressColumnsOf(entry);
      const byAddress = await ownRowsOf(db, { connectionId, entry, table, address, named });
      const byNumber = phone === undefined ? [] : await rowsHoldingNumber(db, table, phoneColumnsOf(table, entry.phone), phone);
      const namesAddress = (row: Row): boolean => theirAddress.some((column) => isFilled(row[column]));
      const soleRows = entry.kind === 'people' ? byNumber.filter((one) => !namesAddress(one.row)) : [];
      const sharedRows = byNumber.filter((one) => !soleRows.includes(one));
      if (phone !== undefined && kept.has(table.id) && byNumber.length > 0) {
        out.keptByPhone!.push({ connectionId, table: table.id, app: entry.appKey, label: table.table.label ?? table.name, reason: kept.get(table.id)!.reason, count: byNumber.length });
      }
      if (sharedRows.length > 0 && !kept.has(table.id)) {
        const links = linkColumnsOf(view, table.id);
        const source: ErasedSource = { id: `phone-${entry.appKey}-${entry.ref}`, kind: 'copy', connectionId, table, app: entry.appKey, ref: entry.ref, label: table.table.label ?? table.name, copies: [], numberOnly: true, rows: [] };
        for (const one of sharedRows) {
          const theirs = new Map<string, ErasedRole>(one.columns.filter((column) => !links.has(column) && table.columns.get(column)?.isPrimaryKey !== true).map((column): [string, ErasedRole] => [column, 'other']));
          const blank = blankRow(table, one.row, theirs, dialect, deps.erasedName, leftOf(table));
          if (blank.columns.length > 0) source.rows.push({ key: rowKeyOf(table, one.row), pk: pkOf(table, one.row), before: one.row, ...blank });
        }
        if (source.rows.length > 0) sources.push(source);
      }
      const found = new Set(byAddress.map((row) => rowKeyOf(table, row)));
      const rows = [...byAddress, ...soleRows.map((one) => one.row).filter((row) => !found.has(rowKeyOf(table, row)))];
      if (rows.length === 0) continue;
      const numberColumns = new Map<Row, string[]>(soleRows.map((one): [Row, string[]] => [one.row, one.columns]));
      if (table.primaryKey.length === 1) keysOf.set(table.id, [...(keysOf.get(table.id) ?? []), ...rows.map((row) => row[table.primaryKey[0]!])]);
      rowsOf.set(table.id, [...(rowsOf.get(table.id) ?? []), ...rows]);
      // A table the law keeps stays whole ("What stays" lists it).
      if (kept.has(table.id)) continue;
      const columns = ownColumns(view, table, entry, forgets);
      const stamp = entry.kind === 'people' ? forgetOf(forgets, table.id)?.stamp : undefined;
      const source: ErasedSource = { id: `people-${entry.appKey}-${entry.ref}`, kind: 'people', connectionId, table, app: entry.appKey, ref: entry.ref, label: table.table.label ?? table.name, entry, rows: [] };
      for (const row of rows) {
        // The number that found them goes even where no rule marks its column personal.
        const held = numberColumns.get(row) ?? [];
        const rowColumns = held.length === 0 ? columns : new Map<string, ErasedRole>([...columns, ...held.filter((column) => !linkColumnsOf(view, table.id).has(column) && table.columns.get(column)?.isPrimaryKey !== true).map((column): [string, ErasedRole] => [column, 'other'])]);
        const blank = blankRow(table, row, rowColumns, dialect, deps.erasedName, leftOf(table));
        // As "delete my details" says when: their outbox reads them as forgotten from now on.
        const stampColumn = stamp === undefined ? undefined : table.columns.get(stamp);
        if (stampColumn !== undefined && (row[stampColumn.name] === null || row[stampColumn.name] === undefined)) blank.values[stampColumn.name] = bindWriteValue(stampColumn, new Date(deps.now()).toISOString(), dialect);
        source.rows.push({ key: rowKeyOf(table, row), pk: pkOf(table, row), before: row, ...blank });
      }
      sources.push(source);
    }

    // ── their copies on other tables (`copy-rows.ts` says which rows, and which columns) ──
    for (const entry of declared) {
      const owner = tableOf(view, entry.table);
      const pks = owner === null ? [] : (keysOf.get(owner.id) ?? []);
      const ownRows = owner === null ? [] : (rowsOf.get(owner.id) ?? []);
      const copyTables = await theirCopyRows({ db, view, copies: entry.copies, address, pks, ownRows, ownTable: owner, ownPhone: entry.phone, tableOf: (id) => tableOf(view, id), phone: phone?.e164 });
      for (const { table, copies: found, rows: all } of copyTables) {
        // On somebody else's row the address is for letters: only a link to one of theirs makes it theirs too.
        const rows = all.filter((theirs) => theirs.links.length > 0 || !others.has(connectionId, table.id, theirs.key));
        // A table the law keeps stays whole, their copies on it included, but for a copy the record does not need.
        const onKept = kept.has(table.id);
        const copies = onKept ? found.filter((copy) => copy.evenIfKept === true) : found;
        if (copies.length === 0) continue;
        const named = new Set(copies.map((copy) => copy.column));
        const source: ErasedSource = {
          id: `copy-${entry.appKey}-${entry.ref}-${copies[0]!.ref}`,
          kind: 'copy',
          connectionId,
          table,
          app: entry.appKey,
          ref: copies[0]!.ref,
          label: table.table.label ?? table.name,
          copies: copies.map((copy) => ({ column: copy.column, via: copy.path === undefined ? copy.via : copy.path.map((step) => step.column).join('.') })),
          rows: [],
        };
        for (const theirs of rows) {
          const columns = onKept ? new Map([...theirs.columns].filter(([column]) => named.has(column))) : theirs.columns;
          if (columns.size === 0) continue;
          source.rows.push({ key: theirs.key, pk: pkOf(table, theirs.row), before: theirs.row, ...blankRow(table, theirs.row, columns, dialect, deps.erasedName, leftOf(table)) });
        }
        if (source.rows.length > 0) sources.push(source);
      }
      // A chained copy's row removed while its parent was theirs (an order line taken off their order) is theirs too.
      for (const copies of owner === null || pks.length === 0 ? [] : chainedGroups(entry.copies)) {
        const steps = chainOf(view, copies[0]!.path!, owner!.id, (id) => tableOf(view, id));
        if (steps === null || steps.length < 2) continue;
        const parentKeys = (await chainParentKeys(db, steps, pks)).map((key) => String(key));
        if (parentKeys.length > 0) chainLinks.push({ connectionId, copyTable: steps[0]!.table.id, via: steps[0]!.column, columns: copies.map((copy) => copy.column), parentTable: steps[0]!.to.id, parentKeys });
      }
    }

    // ── their mail in the apps' outboxes ─────────────────────────────────────
    for (const one of ownOutboxes) {
      let definition: Outbox;
      try {
        definition = JSON.parse(one.definition) as Outbox;
      } catch {
        continue;
      }
      const table = tableOf(view, definition.table);
      if (table === null || table.primaryKey.length === 0 || kept.has(table.id)) continue;
      const recipients = tableOf(view, definition.recipient.table);
      const pks = recipients === null ? [] : (keysOf.get(recipients.id) ?? []);
      const linked = new Set(pks.map(String));
      const matched = (await rowsWhere(db, table, [...(address === '' ? [] : [addressIs(definition.columns.to, address)]), ...(pks.length > 0 ? inList(definition.recipient.via, pks) : [])])).filter((row) => linked.has(String(row[definition.recipient.via])) || (isAddress(row[definition.columns.to], address) && !others.has(connectionId, recipients?.id, row[definition.recipient.via])));
      // A text's row holds the number in `to`.
      const toNumber = phone === undefined || !table.columns.has(definition.columns.to) ? [] : await rowsHoldingNumber(db, table, [definition.columns.to], phone);
      const seen = new Set(matched.map((row) => rowKeyOf(table, row)));
      const rows = [...matched, ...toNumber.map((one) => one.row).filter((row) => !seen.has(rowKeyOf(table, row)))];
      if (rows.length === 0) continue;
      const cols = definition.columns;
      const columns = new Map<string, ErasedRole>([[cols.to, 'email']]);
      for (const column of [cols.was, cols.subjectOverride, cols.bodyOverride]) if (column !== undefined && table.columns.has(column)) columns.set(column, 'other');
      const skipReason = cols.skipReason === undefined ? undefined : table.table.columns.find((column) => column.name === cols.skipReason);
      const source: ErasedSource = { id: `outbox-${one.appKey}`, kind: 'outbox', connectionId, table, app: one.appKey, ref: 'outbox', label: table.table.label ?? table.name, status: cols.status, rows: [] };
      for (const row of rows) {
        const blank = blankRow(table, row, columns, dialect, deps.erasedName, leftOf(table));
        const erased: ErasedRow = { key: rowKeyOf(table, row), pk: pkOf(table, row), before: row, ...blank };
        if (row[cols.status] === 'queued') {
          // Skipped as a message to a person who deleted their details is (`outbox/forgotten.ts`).
          const skip: Row = { [cols.status]: 'skipped' };
          if (cols.error !== undefined) skip[cols.error] = isTextKind(definition, String(row[cols.kind] ?? '')) ? TEXT_NO_NUMBER : 'No email on file';
          if (skipReason !== undefined && (skipReason.logicalType !== 'enum' || (view.model.enums ?? []).some((one) => one.id === skipReason.enumRef && one.values.includes('no-longer-needed')))) skip[cols.skipReason!] = 'no-longer-needed';
          erased.skip = skip;
        }
        source.rows.push(erased);
      }
      sources.push(source);
    }

    for (const [tableId, columns] of left) for (const [column, rows] of columns) out.left.push({ connectionId, table: tableId, column, rows });
    if (sources.length > 0) out.databases.push({ connectionId, db, dialect, view, sources, chainLinks });
  }
  out.others = others;
  return out;
}

/** Writes what `findPersonRows` found: one UPDATE a row, one transaction a database. Answers the rows changed per source. */
export async function writePersonRows(found: PersonRows): Promise<Record<string, number>> {
  const counts: Record<string, number> = {};
  for (const database of found.databases) {
    // Counted once it stands: a transaction the database gave up is run again whole.
    await again(() => database.db.transaction().execute(async (trx) => {
      for (const source of database.sources) {
        for (const row of source.rows) {
          if (Object.keys(row.values).length > 0) {
            let update = trx.updateTable(source.table.id as never).set(row.values as never);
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
