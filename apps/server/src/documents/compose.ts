// SPDX-License-Identifier: MIT
/**
 * The document pipeline's WIRING — what turns `documents/render.ts` from a
 * function nobody calls into a feature.
 *
 * ─── THIS FILE EXISTS BECAUSE OF A PATTERN THIS REPOSITORY KEEPS HITTING ───
 *
 * Four features once passed every layer's tests and were reachable from
 * nothing. The tell was always the same: a grep for the export returned its
 * definition and its test, and no third line. `renderDocument` was in exactly
 * that state until this file — its own suite green, its action's suite green,
 * its job's schema written, and no server anywhere able to draw a document.
 *
 * So the assembly is one named function, called from `compose.ts`, rather than
 * an object literal inline at the call site. It has a name a grep finds, and
 * a place a reader can put a breakpoint.
 *
 * ─── THE SOURCE IS READ WITH THE REQUESTER'S GRANTS ──────────────────
 *
 * `readSource` re-reads the row and its children at render time rather than
 * trusting whatever the trigger captured. Two reasons, and the second is the
 * one that matters: a trigger's snapshot is a minute old by the time the undo
 * window closes, and — more importantly — a document is built from tables the
 * profile MAPS, which can be more than the one that was written. Reading them
 * here is what makes "every mapped table's read grant" a thing the routes can
 * resolve at all.
 */

import { closedToOthers } from '../connections/closed-to-others.js';
import { addOnTablesFor } from '../apps/add-on-tables.js';
import { storedTableRef, tableRefIndex } from '../apps/table-ref.js';
import type { Dialect } from '@adminium/engine';
import { sql, type Kysely } from 'kysely';

import { addOnSettingsRepo, BARE_SLUG, settingsRepo, type DocumentProfile, type InstalledManifest, type MetaDb, type PayableProfile, type RecordRef } from '@adminium/meta';

import type { AddOnRuntimeState } from '../add-ons/runtime.js';
import type { ConnectionManager, SourceDatabase } from '../connections/manager.js';
import { listedReductions, type ListedColumns } from '../crud/adjust/listed.js';
import { compileFilter } from '../crud/filters.js';
import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import { wallTimesAsInstants } from '../crud/instants.js';
import type { Row } from '../crud/mask.js';
import { fetchByPk } from '../crud/records.js';
import { rowLimitContextForUser } from '../crud/row-limit-context.js';
import { createDocumentHolders } from './holders.js';
import { documentRowsReached } from './row-reach.js';
import { loadSnapshotView } from '../data-io/snapshot-view.js';
import { connectionTenantConfig } from '@adminium/meta';
import type { EmailLogger } from '../email/send.js';
import type { FileStore } from '../files/store.js';
import type { NotificationPublisher } from '../notifications/notify.js';
import { sampleListsNaming } from '../apps/sample-ledger.js';
import { createIssuedAs } from './originals.js';
import { outboundKey } from './outbound-key.js';
import { documentCurrency, paidCurrency, payablesOf, paymentsInto } from './currency.js';
import { DocumentReadError, type DocumentInstall, type DocumentWithhold, type ReadFilter, type RenderDeps, type SourceRead } from './render.js';
import { installOfRecord, installOnConnection, installsOf } from '../installs/resolve.js';
import { identityOf, named, sellerNumbersOf, type IdentityDeps, type SellerNumbers } from '../legal/identity.js';
import { legalInstallOf, type LegalInstall } from '../legal/store.js';
import { SOFTWARE_NAME } from '../privacy/business.js';
import { blankWithheld, holderColumnsOf, linkedRowsOf, withholdRulesOf, type TableWithholds } from '../public-api/withhold.js';
import { dayOf, dayOn, keptBy, readStatement, scaled, unscaled, type BalanceAfter, type Narrowing, type StatementPeriod, type StatementSources } from './statement.js';
import { LIST_KEY, mappedTables, type CollectionSource, type NightlySource, type ProfileMapping, type SlotMapping } from './subject.js';
import { tableRulesFor } from '../crud/column-rules.js';
import { storedNights } from '../crud/per-night.js';

// The filter type lives with the renderer, which reads it too, and the key in a file of its own; importers still find both here.
export { outboundKey } from './outbound-key.js';
export type { ReadFilter } from './render.js';

/** Lines read per round trip, and the most one document may list. */
const LINES_PAGE = 200;
export const DOCUMENT_MAX_LINES = 5_000;

/**
 * A row as a document reads it: a `date` column is its DAY (`YYYY-MM-DD`) —
 * a driver hands one back as the server's local midnight, which is no instant
 * at all — and on SQLite a timestamp's wall time is the instant it denotes.
 * The subject then prints a moment on the venue's day (`subject.ts`).
 */
function spelled(row: Record<string, unknown>, table: ResolvedTable, dialect: Dialect): Record<string, unknown> {
  const out: Record<string, unknown> = { ...wallTimesAsInstants(row, table.columns, dialect) };
  for (const [name, column] of table.columns) {
    if (column.logicalType === 'date' && out[name] instanceof Date) out[name] = dayOf(out[name]);
  }
  return out;
}

/**
 * The columns of linked rows a mapping reads, one query per foreign key: a
 * document naming the client's company, address and tax number reads the
 * client row once. Keyed `<fk>.<column>`, the way `buildSubject` asks.
 */
/**
 * The prefix each mapped code column keeps its codes with — the row's own
 * columns by name, a linked table's as `<link>.<column>` — so a code printed
 * in groups keeps its prefix whole. Only columns with a prefix are listed.
 */
export function codePrefixesOf(view: SnapshotView, table: ResolvedTable, mapping: ProfileMapping): Record<string, string> {
  const prefixOf = (of: ResolvedTable, column: string): string => of.table?.columns.find((candidate) => candidate.name === column)?.code?.prefix ?? '';
  const out: Record<string, string> = {};
  for (const mapped of Object.values(mapping)) {
    if (!('column' in mapped)) continue;
    if (!('ref' in mapped)) {
      const prefix = prefixOf(table, mapped.column);
      if (prefix !== '') out[mapped.column] = prefix;
      continue;
    }
    const target = outboundKey(view, table, mapped.ref);
    if (target === null) continue;
    try {
      const prefix = prefixOf(view.table(target.tableId), mapped.column);
      if (prefix !== '') out[`${mapped.ref}.${mapped.column}`] = prefix;
    } catch {
      // A link to a table that is not served: its code is grouped from its start.
    }
  }
  return out;
}

async function readLookups(
  db: Kysely<SourceDatabase>,
  view: SnapshotView,
  table: ResolvedTable,
  row: Readonly<Record<string, unknown>>,
  mapping: ProfileMapping,
  dialect: Dialect,
  narrow?: Narrowing,
  /** A reader's withholds: the holder link read beside what is mapped, and the columns kept for another emptied. */
  held?: { rules: TableWithholds; unheld: Unheld },
): Promise<Record<string, unknown>> {
  const wanted = new Map<string, Set<string>>();
  for (const mapped of Object.values(mapping)) {
    if (!('ref' in mapped)) continue;
    const columns = wanted.get(mapped.ref) ?? new Set<string>();
    columns.add(mapped.column);
    wanted.set(mapped.ref, columns);
  }
  const out: Record<string, unknown> = {};
  for (const [fk, columns] of wanted) {
    const value = row[fk];
    if (value === null || value === undefined) continue;
    const target = outboundKey(view, table, fk);
    if (target === null) continue;
    let linked: ResolvedTable;
    try {
      linked = view.table(target.tableId);
    } catch {
      continue;
    }
    // Only columns the linked table has: a mapping naming one it lacks leaves
    // that slot empty, which a required slot reports by name.
    const readable = [...columns].filter((column) => linked.columns.has(column));
    if (readable.length === 0) continue;
    const holders = held === undefined ? [] : holderColumnsOf(held.rules, linked.id).filter((column) => linked.columns.has(column) && !readable.includes(column));
    let query = db
      .selectFrom(linked.id as never)
      .select([...readable, ...holders] as never)
      .where(target.column as never, '=', value as never);
    // A public reader sees a linked row only as far as their own access to
    // its table goes: outside it, the slot stays empty.
    const narrowing = narrow?.(linked.id) ?? null;
    if (narrowing !== null) query = narrowing(query) as typeof query;
    const found = (await query.limit(1).executeTakeFirst()) as Record<string, unknown> | undefined;
    if (found === undefined) continue;
    await held?.unheld.warm?.(db, linked, [found]);
    const read = spelled(held === undefined ? found : held.unheld(linked, found), linked, dialect);
    for (const column of readable) out[`${fk}.${column}`] = read[column];
  }
  return out;
}

/**
 * One collection's rows, in the order the document lists them: the
 * collection's own `orderBy` (a line's position), else the profile's, then
 * the child's key — so two lines at the same position still come out the same
 * way every time. Read in pages; past {@link DOCUMENT_MAX_LINES} the render
 * fails rather than printing a document with lines silently missing.
 *
 * A line the mapping leaves out (`where`, `unless`: a voided line) is left out
 * as it is read, by the same rule a statement's sources use, and does not
 * count towards the limit: the limit is on what the document prints.
 */
async function readLines(
  db: Kysely<SourceDatabase>,
  child: ResolvedTable,
  /** The link to the document's row — or, for an add-on's rows, the two columns of the pair each row stores, with the pair. */
  fkColumn: string | { match: readonly (readonly [string, string])[] },
  parentValue: unknown,
  orderBy: string | null,
  dialect: Dialect,
  filter: Pick<Extract<SlotMapping, { collection: unknown }>['collection'], 'where' | 'unless'> = {},
): Promise<Record<string, unknown>[]> {
  const matches: readonly (readonly [string, unknown])[] = typeof fkColumn === 'string' ? [[fkColumn, parentValue]] : fkColumn.match;
  // A pair's column the add-on's table does not have is a broken manifest, said as such; a link that is gone reads nothing.
  if (typeof fkColumn !== 'string') {
    for (const [column] of matches) if (!child.columns.has(column)) throw new DocumentReadError(`${child.name} has no column ${column}`);
  } else if (!child.columns.has(fkColumn)) return [];
  // A column the filter names that the table does not have is a stale
  // mapping; reading every line instead would print the voided ones.
  for (const column of [filter.where?.column, filter.unless]) {
    if (column !== undefined && !child.columns.has(column)) throw new DocumentReadError(`${child.name} has no column ${column}`);
  }
  const rows: Record<string, unknown>[] = [];
  for (let offset = 0; ; offset += LINES_PAGE) {
    let query = db.selectFrom(child.id as never).selectAll();
    for (const [column, value] of matches) query = query.where(column as never, '=', value as never);
    if (orderBy !== null && child.columns.has(orderBy)) query = query.orderBy(orderBy as never, 'asc');
    for (const pk of child.primaryKey) query = query.orderBy(pk as never, 'asc');
    const page = (await query.limit(LINES_PAGE).offset(offset).execute()) as Record<string, unknown>[];
    rows.push(...page.filter((line) => keptBy(line, filter)).map((line) => spelled(line, child, dialect)));
    if (rows.length > DOCUMENT_MAX_LINES) {
      throw new DocumentReadError(`more than ${String(DOCUMENT_MAX_LINES)} lines in ${child.name}`);
    }
    if (page.length < LINES_PAGE) break;
  }
  return rows;
}

/** Whether the row a document's row hangs on is there, and is one its reader's own access reaches. */
async function isReached(db: Kysely<SourceDatabase>, view: SnapshotView, table: ResolvedTable, fk: string, value: unknown, narrow?: Narrowing): Promise<boolean> {
  const target = outboundKey(view, table, fk);
  const linked = target === null ? null : view.linkTable(target.tableId);
  if (target === null || linked === null) return false;
  let query = db.selectFrom(linked.id as never).select(target.column as never).where(target.column as never, '=', value as never);
  const narrowing = narrow?.(linked.id) ?? null;
  if (narrowing !== null) query = narrowing(query) as typeof query;
  return (await query.limit(1).executeTakeFirst()) !== undefined;
}

/** How a list of names one level below a line is printed: "Farro · Grilled chicken · Avocado". */
const NAMES_SEPARATOR = ' · ';

/**
 * The names each line lists one level below it (a dish's options), read in
 * one query per list for every line at once, in the list's order then by
 * key, and put on each line as one text (see `LIST_KEY`).
 */
async function addLists(
  db: Kysely<SourceDatabase>,
  view: SnapshotView,
  child: ResolvedTable,
  lines: Record<string, unknown>[],
  lists: CollectionSource['lists'],
  /** Each listed row as the reader may see it: a column kept for its holder is listed as nothing. */
  unheld: Unheld,
): Promise<void> {
  const key = child.primaryKey[0];
  if (lists === undefined || key === undefined || lines.length === 0) return;
  for (const [slotColumn, list] of Object.entries(lists)) {
    let table: ResolvedTable;
    try {
      table = view.table(list.table);
    } catch {
      continue;
    }
    const names = new Map<string, string[]>();
    // A secret is listed by nobody.
    if (table.columns.get(list.column)?.secret === true) {
      for (const line of lines) line[LIST_KEY(slotColumn)] = '';
      continue;
    }
    const keys = [...new Set(lines.map((line) => line[key]).filter((value) => value !== null && value !== undefined))];
    for (let at = 0; at < keys.length; at += LINES_PAGE) {
      let query = db
        .selectFrom(table.id as never)
        .selectAll()
        .where(list.fkColumn as never, 'in', keys.slice(at, at + LINES_PAGE) as never);
      if (list.orderBy !== undefined && table.columns.has(list.orderBy)) query = query.orderBy(list.orderBy as never, 'asc');
      for (const pk of table.primaryKey) query = query.orderBy(pk as never, 'asc');
      const page = (await query.execute()) as Record<string, unknown>[];
      await unheld.warm?.(db, table, page);
      for (const read of page) {
        const row = unheld(table, read);
        const name = row[list.column];
        if (name === null || name === undefined || String(name).trim() === '') continue;
        const owner = String(read[list.fkColumn]);
        names.set(owner, [...(names.get(owner) ?? []), String(name).trim()]);
      }
    }
    for (const line of lines) line[LIST_KEY(slotColumn)] = (names.get(String(line[key])) ?? []).join(NAMES_SEPARATOR);
  }
}

/**
 * A price by the night's nights as a document's lines, keyed by the slot's
 * own columns: a night's `date`, `rate`, `base`, `qty` (1) and `tags`, or a
 * column of the row the rate comes from (`room_type_id.name`). When the rates
 * changed after the stay was priced, one line instead: the first night, the
 * nights as its quantity, no rate — and the stored figure as its `amount` —
 * so the folio never prints lines that disagree with its total.
 */
async function nightlyLines(
  db: Kysely<SourceDatabase>,
  view: SnapshotView,
  table: ResolvedTable,
  stored: Readonly<Record<string, unknown>>,
  source: NightlySource,
  currency: string | null,
): Promise<Record<string, unknown>[]> {
  const rules = tableRulesFor({ view, table });
  if (rules?.perNight?.column !== source.column) throw new DocumentReadError(`${table.name}.${source.column} is not priced by the night`);
  const extra = Object.values(source.columns)
    .filter((column) => column.includes('.'))
    .map((column) => column.split('.')[1]!);
  const nights = await storedNights(db, rules, stored as Record<string, unknown>, currency, extra);
  return nights.lines.map((line) => {
    const out: Record<string, unknown> = {};
    for (const [slotColumn, pseudo] of Object.entries(source.columns)) {
      if (pseudo.includes('.')) out[slotColumn] = line.columns[pseudo.split('.')[1]!] ?? null;
      else if (pseudo === 'tags') out[slotColumn] = line.tags.join(NAMES_SEPARATOR);
      else if (pseudo === 'rate' && nights.stale) out[slotColumn] = slotColumn === 'amount' ? line.amount : null;
      else out[slotColumn] = line[pseudo as 'date' | 'rate' | 'base' | 'qty'] ?? null;
    }
    if (nights.stale && !('amount' in out)) out['amount'] = line.amount;
    return out;
  });
}

/** What an app's profile carries beyond the mapping (see `app-profiles.ts`). */
interface ProfileOptions {
  /** The row's own formatted number is the document's; the register's counter is not used. */
  numberColumn?: string;
  statement?: StatementSources;
  balanceAfter?: BalanceAfter;
}

/** The most rows one balance-after reads; past it the render fails rather than guesses. */
const BALANCE_ROWS_MAX = 5_000;

/** A stored bool (true, 1, '1', 't'), across the drivers' spellings. */
function truthy(value: unknown): boolean {
  if (value === true || value === 1) return true;
  if (typeof value === 'string') return ['1', 't', 'true'].includes(value.toLowerCase());
  return false;
}

/** One row's place in (date, key) order: an undated row comes after every dated one. */
function orderOf(row: Readonly<Record<string, unknown>>, date: string | undefined, key: string): [string, string] {
  const day = date === undefined ? '' : (dayOf(row[date]) ?? '9999-99-99');
  return [day, String(row[key] ?? '')];
}

function before(a: [string, string], b: [string, string]): boolean {
  if (a[0] !== b[0]) return a[0] < b[0];
  const [x, y] = [Number(a[1]), Number(b[1])];
  if (Number.isFinite(x) && Number.isFinite(y) && a[1] !== '' && b[1] !== '') return x <= y;
  return a[1] <= b[1];
}

/** The linked row's balance right after this row, as decimal text; null when it cannot be read. */
async function balanceAfter(
  db: Kysely<SourceDatabase>,
  view: SnapshotView,
  table: ResolvedTable,
  row: Readonly<Record<string, unknown>>,
  spec: BalanceAfter,
  narrow?: Narrowing,
): Promise<string | null> {
  const linkValue = row[spec.via];
  const key = table.primaryKey[0];
  if (linkValue === null || linkValue === undefined || key === undefined) return null;
  const target = outboundKey(view, table, spec.via);
  if (target === null) return null;
  const linked = view.table(target.tableId);
  const heads = [spec.of, ...(spec.minus ?? [])];
  if (heads.some((column) => !linked.columns.has(column))) return null;
  let head = db
    .selectFrom(linked.id as never)
    .select(heads as never)
    .where(target.column as never, '=', linkValue as never);
  const narrowing = narrow?.(linked.id) ?? null;
  if (narrowing !== null) head = narrowing(head) as typeof head;
  const found = (await head.limit(1).executeTakeFirst()) as Record<string, unknown> | undefined;
  if (found === undefined) return null;

  const wanted = [key, spec.sum, spec.times, spec.where?.column, spec.unlessSet, spec.date].filter((c): c is string => c !== undefined);
  if (wanted.some((column) => !table.columns.has(column))) return null;
  const siblings = (await db
    .selectFrom(table.id as never)
    .select([...new Set(wanted)] as never)
    .where(spec.via as never, '=', linkValue as never)
    .limit(BALANCE_ROWS_MAX + 1)
    .execute()) as Record<string, unknown>[];
  if (siblings.length > BALANCE_ROWS_MAX) throw new DocumentReadError(`more than ${String(BALANCE_ROWS_MAX)} rows in ${table.name}`);

  const mine = orderOf(row, spec.date, key);
  let balance = scaled(found[spec.of]) ?? 0n;
  for (const column of spec.minus ?? []) balance -= scaled(found[column]) ?? 0n;
  for (const sibling of siblings) {
    const where = spec.where;
    if (where !== undefined && (typeof where.eq === 'boolean' ? truthy(sibling[where.column]) !== where.eq : String(sibling[where.column]) !== String(where.eq))) continue;
    if (spec.unlessSet !== undefined && sibling[spec.unlessSet] !== null && sibling[spec.unlessSet] !== undefined && sibling[spec.unlessSet] !== '') continue;
    if (!before(orderOf(sibling, spec.date, key), mine)) continue;
    const amount = scaled(sibling[spec.sum]) ?? 0n;
    const times = spec.times === undefined ? null : scaled(sibling[spec.times]);
    balance -= times === null ? amount : (amount * times) / 1_000_000n;
  }
  return unscaled(balance);
}

/**
 * Every table a document drawn by this profile reads: the ones its mapping
 * names, and a statement's source tables — the invoices and payments it
 * lists are as much its contents as the client row. The one set every staff
 * door asks read on, so a statement never shows through one door what
 * another would refuse.
 */
export async function documentReads(profile: DocumentProfile, viewOf: () => Promise<SnapshotView | null>): Promise<readonly string[]> {
  const statement = (profile.options as { statement?: StatementSources }).statement;
  const mapping = profile.mapping as ProfileMapping;
  const reads = new Set(mappedTables(mapping, profile.table));
  if (statement !== undefined) {
    reads.add(statement.documents.table);
    reads.add(statement.payments.table);
  }
  /*
   * A linked row's column whose mapping does not name its table (an older
   * profile) is read all the same: the table is the one the row's foreign
   * key points at, found in the schema — loaded only when such a mapping
   * exists. A key the schema cannot resolve reads nothing, so asks nothing.
   */
  /*
   * A linked row's column is read through the row's own foreign key, whatever
   * table the mapping says it is of: the table the key really points at is
   * what the document reads, so that is the one asked about. (A mapping that
   * named another table would otherwise be judged by the name it gave.) So is
   * the table a balance adds up from. A key the schema cannot resolve reads
   * nothing, so asks nothing.
   */
  const linked = Object.values(mapping).filter((mapped) => 'ref' in mapped);
  const balance = (profile.options as { balanceAfter?: { via?: string } }).balanceAfter;
  if (linked.length > 0 || balance?.via !== undefined) {
    const view = await viewOf();
    let base = null;
    try {
      base = view?.table(profile.table) ?? null;
    } catch {
      base = null;
    }
    if (view !== null && base !== null) {
      for (const via of [...linked.map((mapped) => ('ref' in mapped ? mapped.ref : undefined)), balance?.via]) {
        const target = via === undefined ? undefined : outboundKey(view, base, via)?.tableId;
        if (target !== undefined) reads.add(target);
      }
    }
  }
  return [...reads];
}

/**
 * Whether a document of this profile reads OTHER rows of its record's own
 * table: a list of rows of that table (its children kept beside it), a
 * column of a row of that table it links to, a statement over it, or the
 * balance after it, which adds up the rows before it. For somebody who
 * reaches only some rows of that table, such a document is no more theirs
 * than one that lists another table they read in part.
 */
export function readsBeyondOwnRow(profile: DocumentProfile, view: SnapshotView): boolean {
  const own = view.linkTable(profile.table)?.id ?? profile.table;
  const is = (table: string | undefined): boolean => table !== undefined && (view.linkTable(table)?.id ?? table) === own;
  const listed = (source: CollectionSource): boolean => source.pair === undefined && (is(source.table) || Object.values(source.lists ?? {}).some((list) => is(list.table)));
  const options = profile.options as { statement?: StatementSources; balanceAfter?: unknown };
  if (options.balanceAfter !== undefined) return true;
  if (options.statement !== undefined && (is(options.statement.documents.table) || is(options.statement.payments.table))) return true;
  let base: ResolvedTable | null = null;
  try {
    base = view.table(profile.table);
  } catch {
    base = null;
  }
  for (const mapped of Object.values(profile.mapping as ProfileMapping)) {
    if ('collection' in mapped) {
      if (listed(mapped.collection)) return true;
    } else if ('sources' in mapped) {
      if (mapped.sources.some((source) => 'collection' in source && listed(source.collection))) return true;
    } else if ('ref' in mapped) {
      if (is(mapped.table ?? (base === null ? undefined : outboundKey(view, base, mapped.ref)?.tableId))) return true;
    }
  }
  return false;
}

export interface DocumentPipelineDeps {
  meta: MetaDb;
  manager: ConnectionManager;
  storage: FileStore;
  /** The live add-on runtime; null before the first build. */
  runtime: () => AddOnRuntimeState | null;
  /** Where delivery reports itself; the outcome is on the row regardless. */
  logger?: EmailLogger | undefined;
  /** A record's live pay link, for documents that print one, with the moment it stops opening. */
  payLinkFor?: ((entity: RecordRef) => Promise<string | { url: string; expiresAt: number } | null>) | undefined;
  /** Whether an address is a found person's who has not been told yet (`leads/people.ts`). */
  untold?: ((address: string) => Promise<boolean>) | undefined;
  /** Where a notice to the owners is announced (an original that could not be made). */
  hub?: NotificationPublisher | undefined;
}


/**
 * The connection's currency and timezone. A connection nobody gave a currency
 * has none: a document drawn on it has plain numbers, never dollars.
 *
 * `connectionTenantConfig` reads exactly two columns and holds no DSN key —
 * which is why it exists, and why this uses it rather than the full repo.
 */
async function connectionFacts(
  meta: MetaDb,
  connectionId: string | null,
): Promise<{ currency: string | null; timezone: string }> {
  const config = connectionId === null ? null : await connectionTenantConfig(meta, connectionId);
  return { currency: config?.currency ?? null, timezone: config?.timezone ?? 'UTC' };
}

/** Whether two names may be one business: the same, or one with more to it ("North Studio", "North Studio Ltd"). */
function sameBusiness(one: string, other: string): boolean {
  const words = (name: string) => ` ${name.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((word) => word !== '').join(' ')} `;
  const [a, b] = [words(one), words(other)];
  return a.includes(b) || b.includes(a);
}

export function createDocumentPipeline(deps: DocumentPipelineDeps): RenderDeps {
  /** The install whose settings a document reads: its profile's, else the add-on on its database, else a server-wide one. */
  const documentInstall = async (addOnKey: string, where: DocumentInstall): Promise<string | null> => {
    const installs = installsOf(deps.meta);
    if (where.installId !== null) return where.installId;
    if (where.connectionId !== null) return (await installOnConnection(installs, addOnKey, where.connectionId))?.row.id ?? null;
    return (await installOfRecord(installs, addOnKey, null))?.row.id ?? null;
  };
  /** Whether an add-on keeps the seller's VAT ID in a setting of its own (`vat_id`), beside the tax number its letterhead prints. */
  const keepsVatId = async (install: string | null): Promise<boolean> => {
    if (install === null) return false;
    const document = (await installsOf(deps.meta).findById(install))?.document as { settings?: readonly { key: string }[] | undefined } | undefined;
    return (document?.settings ?? []).some((setting) => setting.key === 'vat_id');
  };
  /** What an app says of its business. Within a save, settings that cannot be read name nobody and leave the save whole: Postgres ends a transaction at its first failed statement. */
  const saidOf = async <T>(app: InstalledManifest, connectionId: string, within: DocumentInstall['db'], ask: (from: IdentityDeps, install: LegalInstall) => Promise<T>): Promise<T | undefined> => {
    const handle = await deps.manager.data(connectionId);
    const db = within ?? handle.db;
    const read = async () => await ask({ meta: deps.meta, dataFor: async () => db }, legalInstallOf(app));
    if (within === undefined || handle.dialect !== 'postgres') return await read();
    await sql`savepoint adm_seller`.execute(db);
    try {
      const said = await read();
      await sql`release savepoint adm_seller`.execute(db);
      return said;
    } catch {
      await sql`rollback to savepoint adm_seller`.execute(db);
      return undefined;
    }
  };
  /** The app a document is of, with its database; null for a document that is no app's. */
  const appOf = async (where: DocumentInstall | undefined): Promise<(InstalledManifest & { connectionId: string }) | null> => {
    if (where?.ownerApp == null || where.connectionId === null) return null;
    const app = await installOnConnection(installsOf(deps.meta), where.ownerApp, where.connectionId);
    // A profile an add-on owns has the add-on here: its papers are no app's.
    return app === null || app.row.kind === 'add-on' ? null : { ...app, connectionId: where.connectionId };
  };
  /**
   * The seller's tax number and VAT ID, for an app's document whose add-on was told neither. One typed for the add-on
   * stands alone: a number of the app's is never put beside it, which could name two businesses on one invoice. Nor is
   * one put beside another business's name typed for the add-on (`sameBusiness`).
   */
  const appNumbers = async (own: Record<string, unknown>, where: DocumentInstall | undefined): Promise<SellerNumbers> => {
    if ([own.tax_number, own.vat_id].some((typed) => typeof typed === 'string' && typed.trim() !== '')) return {};
    const app = await appOf(where);
    if (app === null) return {};
    if (typeof own.business_name === 'string' && own.business_name.trim() !== '') {
      const said = (await saidOf(app, app.connectionId, where?.db, identityOf))?.identity;
      if (named(said) && !sameBusiness(said.name, own.business_name)) return {};
    }
    return (await saidOf(app, app.connectionId, where?.db, sellerNumbersOf)) ?? {};
  };
  /** Who sells, for an app's document whose add-on was told no name; null for a document that is no app's. Read through the save it is asked within. */
  const appSeller = async (where: DocumentInstall | undefined): Promise<{ name: string; address: string[] } | null> => {
    const app = await appOf(where);
    if (app === null) return null;
    const said = (await saidOf(app, app.connectionId, where?.db, identityOf))?.identity;
    if (named(said)) return { name: said.name.trim(), address: (said.address ?? '').split('\n').map((line) => line.trim()).filter((line) => line !== '') };
    // The workspace's name is the server's own business: a second shop on it is another one.
    const workspace = app.row.instanceSlug === BARE_SLUG ? await settingsRepo(deps.meta).get('branding.appName').catch(() => null) : null;
    return { name: typeof workspace === 'string' && workspace.trim() !== SOFTWARE_NAME ? workspace.trim() : '', address: [] };
  };
  return {
    meta: deps.meta,
    untold: deps.untold,
    storage: deps.storage,
    runtime: deps.runtime,
    holders: createDocumentHolders({ meta: deps.meta, manager: deps.manager }),
    ...(deps.logger === undefined ? {} : { logger: deps.logger }),
    ...(deps.payLinkFor === undefined ? {} : { payLinkFor: deps.payLinkFor }),
    ...(deps.hub === undefined ? {} : { hub: deps.hub }),
    issuedAs: createIssuedAs({ meta: deps.meta, manager: deps.manager }),
    isSample: async (connectionId, table, pk) => {
      const found = (await loadSnapshotView(deps.meta, connectionId)).linkTable(table);
      return found !== null && (await sampleListsNaming(deps.meta, (await deps.manager.data(connectionId)).db, connectionId, found, pk)).length > 0;
    },

    /**
     * What a render needs from the connection when it reads no row.
     *
     * The same two facts `readSource` takes off the connection for a mapped
     * render, resolved the same way — an intent must not draw a document dated
     * in a different timezone than one drawn from a row on the same connection.
     */
    connectionFacts: async (connectionId) => await connectionFacts(deps.meta, connectionId),

    settingsFor: async (addOnKey, where) => {
      const install = await documentInstall(addOnKey, where);
      const own = install === null ? {} : await addOnSettingsRepo(deps.meta).valuesForInstall(install);
      // The app's VAT ID where the add-on keeps one and was told none: what an e-invoice's data names its seller by.
      if (where.ownerApp == null || !(await keepsVatId(install))) return own;
      const { vatId } = await appNumbers(own, where);
      return vatId === undefined ? own : { ...own, vat_id: vatId };
    },

    /**
     * The letterhead, the first of these that names somebody.
     *
     *   1. THE ADD-ON'S OWN `business_name` / `business_lines` / `logo_data_url`
     *      — what somebody typed into the settings panel FOR DOCUMENTS. It
     *      wins because it is the only one chosen for this purpose.
     *   2. For an app's document, who its customers deal with: the owner's
     *      words under Legal texts, else the name and address in the app's
     *      own settings (`legal.identity`).
     *   3. The workspace's own name, so a deployment that never opened that
     *      panel still produces a document with a name on it.
     *   4. The product name, a placeholder that looks like one. NEVER on an
     *      app's document: an invoice names no seller rather than a wrong
     *      one, and an add-on that needs one holds it back.
     *
     * The tax number goes the same way by itself: typed for the add-on, else
     * the app's own (`legal.identity.taxNumber`), else its VAT ID where the
     * add-on has no setting of its own for that one.
     *
     * A DOCUMENT'S OWN AUTHORED VALUES BEAT THEM ALL and never reach here:
     * they are in the body, and the renderer prefers them (an invoice made in
     * March keeps March's letterhead however this panel is edited afterwards).
     */
    business: async (addOnKey?: string, where?: DocumentInstall) => {
      const install = addOnKey === undefined ? null : await documentInstall(addOnKey, where ?? { installId: null, connectionId: null });
      const own = install === null ? {} : await addOnSettingsRepo(deps.meta).valuesForInstall(install);
      const typed = typeof own.business_name === 'string' ? own.business_name : '';
      const lines = Array.isArray(own.business_lines)
        ? own.business_lines.filter((line): line is string => typeof line === 'string')
        : [];
      const logo = typeof own.logo_data_url === 'string' ? own.logo_data_url : '';

      /*
       * The rest of the letterhead, each only when somebody typed it: an
       * empty field is not sent at all, so a provider never draws a "Tax
       * number:" label with nothing after it.
       */
      const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');
      const numbers = await appNumbers(own, where);
      const taxNumber = text(own.tax_number) || numbers.taxNumber || (numbers.vatId !== undefined && !(await keepsVatId(install)) ? numbers.vatId : '');
      const extras = {
        ...(taxNumber === '' ? {} : { taxNumber }),
        ...(text(own.payment_instructions) === '' ? {} : { paymentInstructions: text(own.payment_instructions) }),
        ...(text(own.footer) === '' ? {} : { footer: text(own.footer) }),
      };

      if (typed !== '') {
        return { name: typed, lines, ...(logo === '' ? {} : { logoDataUrl: logo }), ...extras };
      }
      const seller = await appSeller(where);
      if (seller !== null) return { name: seller.name, lines: lines.length > 0 ? lines : seller.address, ...(logo === '' ? {} : { logoDataUrl: logo }), ...extras };
      const workspace = await settingsRepo(deps.meta)
        .get('branding.appName')
        .catch(() => null);
      const name = typeof workspace === 'string' && workspace !== '' ? workspace : 'Adminium';
      return { name, lines, ...(logo === '' ? {} : { logoDataUrl: logo }), ...extras };
    },

    /*
     * `tables` is the mapped-table list the ROUTE resolved grants over; the
     * read itself follows the mapping, so it is named and not used here.
     */
    readSource: async ({ profile, pk, period, locale, at, readFilters, withhold, reader, db: within }): Promise<SourceRead | null> => {
      const view = await loadSnapshotView(deps.meta, profile.connectionId);
      const handle = await deps.manager.data(profile.connectionId);
      const { dialect } = handle;
      const db = within ?? handle.db;
      // No page is drawn of a private table, or one that lists its rows, for anybody: a page outlives the screen it was asked from.
      const reads = await documentReads(profile, async () => view);
      if (reads.some((table) => closedToOthers(view.linkTable(table)?.table))) return null;
      /*
       * WHOSE ROWS. Drawn for a staff member who asked for it, the document is
       * of a record they reach, and of other tables they read whole (`row-
       * reach.ts`), as their roles stand NOW. Anything else is a row that is
       * not there: the answer a deleted row gets, so asking tells nothing.
       */
      if (reader !== undefined) {
        const rows = await rowLimitContextForUser(deps.meta, reader, profile.connectionId, view.model);
        const reached = await documentRowsReached({ rows, view, db: async () => db as Kysely<SourceDatabase>, head: profile.table, pk: pk as Row, reads, beyondRow: readsBeyondOwnRow(profile, view), action: 'read' });
        if (!reached) return null;
      }
      return await readProfileSource({
        db: db as Kysely<SourceDatabase>,
        view,
        profile,
        pk,
        period,
        ...(locale === undefined ? {} : { locale }),
        at,
        facts: await connectionFacts(deps.meta, profile.connectionId),
        payables: await payablesOf(deps.meta, profile.connectionId),
        paidIn: paidCurrency(deps.meta, profile.connectionId),
        dialect,
        ...(readFilters === undefined ? {} : { narrow: narrowingOf(db as Kysely<SourceDatabase>, view, dialect, readFilters) }),
        ...(withhold === undefined ? {} : { withhold }),
        ...((await pairsFor(deps.meta, profile, view)) ?? {}),
      });
    },
  };
}

/**
 * What a list of an add-on's rows needs before the read: where the add-on's
 * tables are right now (nothing while it is absent, detached from the app
 * that made this table, or switched off there) and how this table is named
 * in the add-on's rows. Asked only of a profile that has such a list; the
 * meta store is read here, before the source's handle is used.
 */
async function pairsFor(meta: MetaDb, profile: DocumentProfile, view: SnapshotView): Promise<{ pairs: NonNullable<Parameters<typeof readProfileSource>[0]['pairs']> } | null> {
  const paired = Object.values(profile.mapping as ProfileMapping).some((mapped) => ('collection' in mapped ? mapped.collection.pair !== undefined : 'sources' in mapped && mapped.sources.some((source) => 'collection' in source && source.collection.pair !== undefined)));
  if (!paired) return null;
  const tables = await addOnTablesFor(meta, profile.connectionId, view.model);
  const index = await tableRefIndex(meta, profile.connectionId, view.model);
  return {
    pairs: {
      tableOf: (addOn, ref) => tables(addOn, ref, profile.table)?.tableId ?? null,
      appliedOf: (addOn, ref) => tables(addOn, ref, profile.table)?.applied,
      stored: storedTableRef(index, profile.table),
    },
  };
}

/** An amount as taken off: its own digits behind a minus (nothing for an empty one, and no minus before a zero). */
export function takenOff(value: unknown): unknown {
  if (value === null || value === undefined) return value;
  const text = String(value).trim();
  if (text === '' || /^-?0*(\.0*)?$/.test(text)) return value;
  return text.startsWith('-') ? text.slice(1) : `-${text}`;
}

/** Each row as the reader may see it: the columns a `withhold` keeps for another holder emptied (no withhold: as read). */
function heldFrom(view: SnapshotView, withhold: DocumentWithhold | undefined): Unheld {
  if (withhold === undefined) return Object.assign((_table: ResolvedTable, row: Record<string, unknown>) => row, { warm: async () => {} });
  // The rows a rule's linked conditions read (a ticket's order), by table, read before the rows are shown: not read, withheld.
  const linked = new Map<string, Map<string, Map<string, Record<string, unknown>>>>();
  const unheld = (table: ResolvedTable, row: Record<string, unknown>) => {
    const rules = withholdRulesOf(withhold.rules, table.id);
    return rules.length === 0 ? row : blankWithheld(view, table, rules, row, withhold.reader, { readerKey: withhold.readerKey, linked: linked.get(table.id) });
  };
  const warm = async (db: Kysely<SourceDatabase>, table: ResolvedTable, rows: readonly Record<string, unknown>[]) => {
    const rules = withholdRulesOf(withhold.rules, table.id);
    if (!rules.some((rule) => (rule.when?.linked ?? []).length > 0) || rows.length === 0) return;
    const into = linked.get(table.id) ?? new Map<string, Map<string, Record<string, unknown>>>();
    for (const [via, found] of await linkedRowsOf(db, view, table, rules, rows)) into.set(via, new Map([...(into.get(via) ?? []), ...found]));
    linked.set(table.id, into);
  };
  return Object.assign(unheld, { warm });
}

/** Each row as the reader may see it, and — before — the rows its rules' linked conditions read. */
type Unheld = ((table: ResolvedTable, row: Record<string, unknown>) => Record<string, unknown>) & {
  warm?: (db: Kysely<SourceDatabase>, table: ResolvedTable, rows: readonly Record<string, unknown>[]) => Promise<void>;
};

/**
 * A public reader's filters as a {@link Narrowing}: each table's filter
 * compiled against that table and ANDed into its query. A table with no entry
 * is read whole — the caller decided which tables need one.
 */
export function narrowingOf(
  db: Kysely<SourceDatabase>,
  view: SnapshotView,
  dialect: Dialect,
  filters: ReadonlyMap<string, ReadFilter>,
): Narrowing {
  return (tableId) => {
    const filter = filters.get(tableId) ?? null;
    if (filter === null) return null;
    if (typeof filter === 'function') return filter;
    const table = view.table(tableId);
    // Server-side and never shown: a filter on a personal column still applies.
    const ctx = { view, table, canReadPii: true, dynamic: db.dynamic, dialect };
    return (query) =>
      (query as { where: (build: (eb: never) => unknown) => unknown }).where((eb) => compileFilter(eb, ctx, filter));
  };
}

/**
 * The row a document is drawn from, and everything around it the mapping
 * names: its lines in order, the columns of rows it links to, its own
 * currency and number, and — for a statement — the period's entries.
 */
export async function readProfileSource(input: {
  db: Kysely<SourceDatabase>;
  view: SnapshotView;
  profile: DocumentProfile;
  pk: Readonly<Record<string, unknown>>;
  period?: StatementPeriod | undefined;
  at: number;
  facts: { currency: string | null; timezone: string };
  /** The connection's payables: a record that can be paid says which currency it is in. */
  payables?: readonly PayableProfile[] | undefined;
  /** What a record was paid in, by its table and key (`currency.ts`). */
  paidIn?: ((table: string, rowKey: string) => Promise<string | null>) | undefined;
  /** A public reader's narrowing of the linked and statement tables. */
  narrow?: Narrowing | undefined;
  /** How this connection's driver spells days and times. */
  dialect: Dialect;
  /** Columns kept for a row's holder, emptied for the reader the document is drawn for. */
  withhold?: DocumentWithhold | undefined;
  /** For a list of an add-on's rows found by a pair: the add-on's table as it stands (null: not here for this row's table), and this table's stored name. */
  pairs?: { tableOf(addOn: string, ref: string): string | null; appliedOf?(addOn: string, ref: string): ListedColumns | undefined; stored: string } | undefined;
  /** The language the document is drawn in. */
  locale?: string | undefined;
}): Promise<SourceRead | null> {
  const { db, view, profile, facts, dialect } = input;
  const table = view.table(profile.table);
  const unheld = heldFrom(view, input.withhold);

  // By the key's own columns: nothing else whoever asked sent beside them names a column here.
  const key = Object.fromEntries(table.primaryKey.filter((column) => input.pk[column] !== undefined).map((column) => [column, input.pk[column]]));
  if (table.primaryKey.length === 0 || Object.keys(key).length !== table.primaryKey.length) return null;
  const found = (await fetchByPk(db, table, key as never)) as Record<string, unknown> | undefined;
  // The row was deleted between the trigger and the job — the undo
  // window's ordinary outcome, and a SKIP rather than a failure.
  if (found === undefined) return null;
  await unheld.warm?.(db, table, [found]);
  const stored = unheld(table, found);
  const row = spelled(stored, table, dialect);

  const options = profile.options as ProfileOptions;
  const payables = input.payables ?? [];
  const via = paymentsInto(payables, table)?.link ?? options.balanceAfter?.via;
  const paid = via === undefined ? null : outboundKey(view, table, via);
  const paidTable = paid === null ? null : view.linkTable(paid.tableId);
  const currency = await documentCurrency({
    db,
    view,
    payables,
    table,
    row,
    paidFor: paid === null || paidTable === null ? null : { table: paidTable, column: paid.column, value: row[via!] },
    lists: options.statement === undefined ? null : view.linkTable(options.statement.documents.table),
    paidIn: input.paidIn,
    connection: facts.currency,
  });

  /*
   * Child rows, one query per mapped collection.
   *
   * ONE QUERY PER COLLECTION and not a join: a document has at most a
   * handful of collections, each is keyed by one foreign column, and a
   * join would multiply the header row by the line count and leave this
   * file to un-multiply it. The N here is the number of MAPPED
   * collections, not the number of rows.
   */
  const mapping = profile.mapping as ProfileMapping;
  const collections: Record<string, readonly Record<string, unknown>[]> = {};
  const parentKey = table.primaryKey[0];
  /** One child-row source's lines, with the names each lists one level below it. */
  const linesOf = async (source: CollectionSource): Promise<{ child: ResolvedTable | null; lines: Record<string, unknown>[] } | null> => {
    let child: ResolvedTable;
    // An add-on's rows for this row: its table as it stands now, and the pair they carry. Absent, detached or off: an empty list.
    const pairTable = source.pair === undefined ? undefined : (input.pairs?.tableOf(source.pair.addOn, source.pair.table) ?? null);
    if (pairTable === null) return { child: null, lines: [] };
    try {
      child = view.table(pairTable ?? source.table);
    } catch {
      return source.pair === undefined ? null : { child: null, lines: [] };
    }
    // The row's key as text: the pair's column is text on every engine, and a number is never cast in SQL.
    const by = source.pair === undefined ? source.fkColumn : { match: [[source.pair.matchTable, input.pairs?.stored ?? table.id], [source.pair.matchRow, String(row[parentKey!])]] as const };
    // Of a row that hangs on nothing, or whose link is gone, there are none.
    const parent = source.of === undefined ? row[parentKey!] : (stored[source.of] ?? null);
    if (parent === null || (source.of !== undefined && !(await isReached(db, view, table, source.of, parent, input.narrow)))) return { child, lines: [] };
    const read = await readLines(db, child, by, parent, source.orderBy ?? profile.orderBy ?? null, dialect, source);
    await unheld.warm?.(db, child, read);
    const shown = read.map((line) => unheld(child, line));
    // What was taken off an order is kept a row a line: listed, each offer, code or voucher is one row, named in the document's language.
    const applied = source.pair === undefined ? undefined : input.pairs?.appliedOf?.(source.pair.addOn, source.pair.table);
    const listed = applied === undefined ? shown : listedReductions(shown, applied, input.locale ?? 'en-US');
    // An amount the mapping prints as taken off: the same digits with a minus, never worked out as a number.
    const lines = (source.takenOff ?? []).length === 0 ? listed : listed.map((line) => ({ ...line, ...Object.fromEntries(source.takenOff!.map((column) => [column, takenOff(line[column])])) }));
    await addLists(db, view, child, lines, source.lists, unheld);
    return { child, lines };
  };
  for (const [slotId, mapped] of Object.entries(mapping)) {
    if (parentKey === undefined) continue;
    if ('collection' in mapped) {
      const read = await linesOf(mapped.collection);
      if (read !== null) collections[slotId] = read.lines;
      continue;
    }
    if (!('sources' in mapped)) continue;
    // Several sources, read in order and put in the slot's own columns (a folio's nights, then its extras, then its charges).
    const out: Record<string, unknown>[] = [];
    for (const source of mapped.sources) {
      if ('nightly' in source) {
        out.push(...(await nightlyLines(db, view, table, stored, source.nightly, currency)));
      } else {
        const read = await linesOf(source.collection);
        for (const line of read?.lines ?? []) {
          const keyed: Record<string, unknown> = line['id'] === undefined ? {} : { id: line['id'] };
          for (const [slotColumn, column] of Object.entries(source.collection.columns)) keyed[slotColumn] = line[column];
          for (const slotColumn of Object.keys(source.collection.lists ?? {})) keyed[slotColumn] = line[LIST_KEY(slotColumn)];
          out.push(keyed);
        }
      }
      if (out.length > DOCUMENT_MAX_LINES) throw new DocumentReadError(`more than ${String(DOCUMENT_MAX_LINES)} lines in ${slotId}`);
    }
    collections[slotId] = out;
  }

  const own = options.numberColumn;
  const statement =
    options.statement === undefined || parentKey === undefined
      ? undefined
      : await readStatement({
          db,
          view,
          sources: options.statement,
          clientKey: row[parentKey],
          period: input.period ?? 'all',
          today: dayOn(input.at, facts.timezone),
          timezone: facts.timezone,
          ...(input.narrow === undefined ? {} : { narrow: input.narrow }),
        });

  /*
   * The linked rows' columns, and — for a receipt — the balance as it stood
   * right after this row rather than as it stands now: a receipt drawn again
   * after a later payment still says what was left at this one.
   */
  const lookupsWithBalance = async (): Promise<Record<string, unknown>> => {
    const lookups = await readLookups(db, view, table, row, mapping, dialect, input.narrow, input.withhold === undefined ? undefined : { rules: input.withhold.rules, unheld });
    const spec = options.balanceAfter;
    if (spec !== undefined) {
      const left = await balanceAfter(db, view, table, row, spec, input.narrow);
      if (left !== null) lookups[`${spec.via}.${spec.column}`] = left;
      else delete lookups[`${spec.via}.${spec.column}`];
    }
    return lookups;
  };

  /*
   * The connection's OWN timezone (0018), not the server's: a document dated
   * off the process clock's zone is dated off somebody else's Tuesday. The
   * currency is the RECORD's own where one is known — an invoice in yen on a
   * connection that bills in euros is still in yen (`currency.ts`).
   */
  return {
    row,
    collections,
    lookups: await lookupsWithBalance(),
    codePrefixes: codePrefixesOf(view, table, mapping),
    entity: {
      connectionId: profile.connectionId,
      table: profile.table,
      pk: Object.fromEntries(table.primaryKey.map((column) => [column, row[column]])),
      label: String(row[table.primaryKey[0] ?? 'id'] ?? ''),
    },
    currency,
    timezone: facts.timezone,
    ...(own === undefined || !table.columns.has(own)
      ? {}
      : { ownNumber: row[own] === null || row[own] === undefined || row[own] === '' ? null : String(row[own]) }),
    ...(statement === undefined ? {} : { statement }),
  };
}

/** Every table a set of profiles reads — what the routes resolve grants over. */
export { mappedTables } from './subject.js';
