// SPDX-License-Identifier: MIT
/**
 * A PERSON'S DATA, FOUND BY THEIR ADDRESS: everything the install keeps
 * about one e-mail address, source by source.
 *
 *   - every people table an installed app declares (`people/declared.ts`,
 *     the owner's overrides included): the rows whose address column is the
 *     address;
 *   - each declared copy of a person on another table, row by row as
 *     `copy-rows.ts` finds them: by a link back to one of the person's rows,
 *     by the address, or by one of their phone numbers;
 *   - the app's own outbox: mail to the address, or to one of their rows;
 *   - the consent log (by the address and by each of their rows), the ticks
 *     held for a click in a mail (`people/confirm-tick.ts`), and the
 *     do-not-email list, through the consent door (never by reading their
 *     address columns: those hold keyed hashes);
 *   - every installed forms add-on's answers given by the address (a
 *     sign-up still waiting for its confirmation included), the files those
 *     answers came with, and the survey invitations sent to it
 *     (`form-answers.ts`);
 *   - what Adminium keeps itself (`meta-sources.ts`).
 *
 * It reads as the privacy action, not as a role: no table limit, no row
 * limit, no masked column stands between the request and the person's rows
 * (a role's limits would hide the very links that tie rows to a person).
 * A private table is not read: its rows are the people's they belong to.
 * Secret columns (a password's hash, a key) are never read out.
 *
 *   - every installed chat add-on's conversations with the address typed in
 *     them, or that became one of their rows or copies, with their messages
 *     and the answerer's choices (`chat-transcripts.ts`);
 *   - every installed add-on that finds people: the found person's rows that
 *     name one of their rows or that a tell mail to the address names, those
 *     mails, and the sources of their fields (`found-people.ts`);
 *   - what they hold on an add-on's table that names its holders (a voucher, a
 *     gift card, points), and the add-on's mail to them about it
 *     (`held-tables.ts`);
 *   - "Pages they saw": at "Per visitor", the visitors who said yes and sent
 *     a form with the address, and the pages each saw (`page-visits.ts`).
 *
 * Only the sources this release has are searched.
 *
 * A request narrowed to some apps (`scope.ts`: a shop owner's
 * `privacy.people`) reads only those apps' people tables, copies and
 * outboxes, what is held on an add-on that only those apps use, the consent
 * rows and Adminium's own rows about the rows found there; never a store
 * matched by the address alone, the do-not-email list, a forms add-on's
 * answers or a chat's conversations.
 *
 * An app may keep two addresses for a person, one for letters and one to sign
 * in with (`whose.ts`). Everybody an address is on is found and named
 * (`people-list.ts`), and what is read is the rows of the people meant.
 *
 * The address is compared as `normaliseAddress` spells it, trimmed and in
 * lower case on both sides; nothing else is folded.
 */
import { KEPT_BY_LAW_REASONS, type KeptByLawReason, type Outbox, type RecordClass } from '@adminium/manifest';
import { appOutboxesRepo, appTablesRepo, connectionTenantConfig, manifestsRepo, payableProfilesRepo, realTableOf, surfaceMembersRepo, type MetaDb, shippingBookingsRepo } from '@adminium/meta';
import { sql, type Kysely } from 'kysely';

import { looksLikeAddress, type ConsentEvent, type ConsentService } from '../consent/index.js';
import type { ConsentConfirmation } from '@adminium/meta';
import { addressKey, hashAddress } from '../public-api/claim-code.js';
import type { ConnectionManager, SourceDatabase } from '../connections/manager.js';
import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import type { LoggedOpen } from '../crud/read-log-door.js';
import { loadSnapshotView } from '../data-io/snapshot-view.js';
import { ValidationFailedError } from '../errors.js';
import { translatorFor, translatorIn } from '../i18n/server-i18n.js';
import { rowKeyOf } from '../payments/payables.js';
import { peopleTablesOf } from '../people/tables-of.js';
import { addressColumnsOf, keyColumnOf, type DeclaredPeopleTable } from '../people/declared.js';
import { normaliseAddress } from '../public-api/claim-code.js';
import { theirCopyRows } from './copy-rows.js';
import { copyFileIds, type CopyRowFiles } from './erase-meta.js';
import { erasedColumns } from './erase-values.js';
import { chatSources, findChatRows, type TheirRow } from './chat-transcripts.js';
import { findFormRows, formSources } from './form-answers.js';
import { findHeld } from './held-tables.js';
import { gatherOthers, Others } from './others.js';
import { reviewSources } from './reviews.js';
import type { AddOnInstalls } from '../apps/table-ref.js';
import { findFoundPeopleRows, foundPeopleSources } from './found-people.js';
import { addFound, findInMeta, ROWS_MAX, type FoundRow } from './meta-sources.js';
import { customerActivitySources, findCustomerActivity } from './customer-activity.js';
import { findPageVisits, pageVisitSources } from './page-visits.js';
import type { ChatForget } from '../chat/transcripts.js';
import { addressIs, exported, NO_SECRETS, PRESENT, rowsByKey, sameRow, tableOf, type PhoneTarget, type RowTarget } from './reading.js';
import { inScope, type AppScope } from './scope.js';
import { findRowsByPhone } from '../sms/consent/find-rows.js';
import { papersOf } from './papers.js';
import { personAt, type Person } from './whose.js';
import { stillRunning, type StillRunning } from './still-running.js';
import type { FoundSource } from './types.js';
import { isAddress, plainRow, sameName } from './values.js';

export { addressIs, NO_SECRETS, PRESENT, ROW_SUBJECT, rowsByKey, rowSubject, tableOf, type RowTarget } from './reading.js';
export { SOURCE_KINDS, type FoundSource, type SourceGroup, type SourceKind } from './types.js';

/** Rows of a kept-by-law table that point at one of the person's rows (an invoice to them): "What stays" lists them. */
export interface LawLinkedRows {
  connectionId: string;
  table: string;
  app: string;
  label: string;
  reason: KeptByLawReason;
  count: number;
  /** Their row keys: a label on one of these orders goes, though the order stays. */
  keys: string[];
}

/** How many rows of one table are read: every row of theirs is counted, though the download keeps {@link ROWS_MAX}. */
const TABLE_ROWS_MAX = 1_000_000;
/** How many keys go in one `in (…)`. */
const KEYS_AT_ONCE = 500;

export interface FindOptions {
  /** Only their rows in the apps' tables, past the download's cap: what an erasure needs to find their labels. */
  rowsOnly?: boolean;
}

/** An order that points at one of their rows by a key alone, on a table that has parcels booked. */
export interface ParcelRow {
  connectionId: string;
  table: string;
  tableName: string;
  key: string;
  /** What its table is called. */
  label?: string;
  /** It points at somebody else as well. */
  shared?: true;
}

export interface PersonFound {
  /** As `normaliseAddress` spells it. */
  address: string;
  /** Their name (and company) as the first people row found gives it; null when no row holds it. */
  person: { name: string | null; company: string | null } | null;
  sources: FoundSource[];
  /** What Adminium keeps that may be somebody else's, and nothing tells: for somebody to look at, and never in a download. */
  unsure: FoundSource[];
  /** Kept-by-law rows that point at them. */
  lawLinked: LawLinkedRows[];
  /** Rows that point at them, of a record class the law keeps: no erasure touches one, and "What stays" says so. */
  classLinked: LawLinkedRows[];
  /** What of theirs still runs (a membership nobody ended): an erasure ends none of it. */
  running: StillRunning[];
  /** The rows of read-logged tables among them, by key: whoever is handed these writes them to the read log first. */
  loggedRows: Omit<LoggedOpen, 'door'>[];
  /** Orders with a parcel booked that point at them by a key alone: their labels are theirs. */
  parcelRows: ParcelRow[];
}

export interface PrivacyFindDeps {
  meta: MetaDb;
  manager: Pick<ConnectionManager, 'data'>;
  consent: ConsentService;
  /** Makes the chat store forget an erased conversation (`chat/store.ts`). */
  chatForget?: ChatForget | undefined;
  /** `ADMINIUM_SECRET`: "Pages they saw" is found by the address's keyed hash; absent, it is not searched. */
  secret?: string | undefined;
  /** What is installed: a reviews add-on's reviews their people rows left (`reviews.ts`); absent, they are not searched. */
  reviewInstalls?: (() => Promise<AddOnInstalls>) | undefined;
}

/** The states in which an app still holds a table. */
export const HELD = new Set(['created', 'adopted', 'shared']);

/** The address a search is for, as kept; refused when it is no address. */
export function searchAddress(raw: string): string {
  if (!looksLikeAddress(raw)) throw new ValidationFailedError('That is not an e-mail address.', { field: 'address' });
  return normaliseAddress(raw);
}

async function rowsWhere(db: Kysely<SourceDatabase>, table: ResolvedTable, conditions: ReturnType<typeof sql<boolean>>[], limit: number | null = TABLE_ROWS_MAX): Promise<Row[]> {
  if (conditions.length === 0) return [];
  const query = db
    .selectFrom(table.id as never)
    .selectAll()
    .where(sql<boolean>`(${sql.join(conditions, sql` or `)})`);
  return (await (limit === null ? query : query.limit(limit)).execute()) as Row[];
}

/**
 * The rows of a table that link to a person who isn't one of theirs
 * (`keysOf`: theirs, per people table), by key, with the names and addresses
 * of those people. A row that links to nobody else is not in it.
 */
async function othersLinked(input: { db: Kysely<SourceDatabase>; view: SnapshotView; declared: readonly DeclaredPeopleTable[]; table: ResolvedTable; rows: readonly Row[]; keysOf: ReadonlyMap<string, readonly unknown[]> }): Promise<Map<string, string[]>> {
  const { db, view, declared, table, rows, keysOf } = input;
  const out = new Map<string, string[]>();
  for (const relation of view.model.relations) {
    if (relation.through !== null || relation.from.tableId !== table.id || relation.from.columns.length !== 1) continue;
    const column = relation.from.columns[0]!;
    const people = tableOf(view, relation.to.tableId);
    const entries = people === null ? [] : declared.filter((entry) => entry.kind === 'people' && tableOf(view, entry.table)?.id === people.id);
    if (people === null || entries.length === 0) continue;
    const theirs = new Set((keysOf.get(people.id) ?? []).map(String));
    const linking = rows.filter((row) => row[column] !== null && row[column] !== undefined && !theirs.has(String(row[column])));
    const keys = [...new Map(linking.map((row) => [String(row[column]), row[column]])).values()];
    const said = new Map<string, string[]>();
    const columns = [...new Set(entries.flatMap((entry) => [entry.name, ...addressColumnsOf(entry)]))].filter((one): one is string => one !== null && people.columns.has(one));
    for (let at = 0; at < keys.length; at += KEYS_AT_ONCE) {
      const found = await rowsWhere(db, people, [sql<boolean>`${sql.ref(relation.to.columns[0]!)} in (${sql.join(keys.slice(at, at + KEYS_AT_ONCE).map((key) => sql`${key as never}`))})`], null);
      for (const person of found) said.set(String(person[relation.to.columns[0]!]), columns.flatMap((one) => (typeof person[one] === 'string' ? [person[one]] : [])));
    }
    for (const row of linking) out.set(rowKeyOf(table, row), [...(out.get(rowKeyOf(table, row)) ?? []), ...(said.get(String(row[column])) ?? [])]);
  }
  return out;
}

/** Each installed app on a database: its key, the manifest it stored, and its records of its tables. */
export interface AppOnDatabase {
  appKey: string;
  document: { requiredSchema?: { tables?: unknown }; recordClasses?: readonly RecordClass[] } | null;
}

/** The tables of the database (by snapshot id) that belong to a record class with a `law` word, and which law. */
export async function classTablesOf(meta: MetaDb, connectionId: string, apps: readonly AppOnDatabase[], view: SnapshotView): Promise<Map<string, { reason: KeptByLawReason; app: string }>> {
  const out = new Map<string, { reason: KeptByLawReason; app: string }>();
  for (const app of apps) {
    const classes = (app.document?.recordClasses ?? []).filter((one) => one.law !== undefined && (KEPT_BY_LAW_REASONS as readonly string[]).includes(one.law));
    if (classes.length === 0) continue;
    const names = await appTablesRepo(meta).realNames(connectionId, app.appKey);
    for (const one of classes) {
      for (const ref of one.tables) {
        const real = names[ref];
        const table = real === undefined ? null : tableOf(view, real);
        if (table !== null && !out.has(table.id)) out.set(table.id, { reason: one.law!, app: app.appKey });
      }
    }
  }
  return out;
}

/** The kept-by-law reason of each table of the database (by snapshot id), from the apps' `keep` words. */
export async function keptTablesOf(meta: MetaDb, connectionId: string, apps: readonly AppOnDatabase[], view: SnapshotView): Promise<Map<string, { reason: KeptByLawReason; app: string }>> {
  const out = new Map<string, { reason: KeptByLawReason; app: string }>();
  const records = await appTablesRepo(meta).forConnection(connectionId);
  for (const app of apps) {
    const tables = Array.isArray(app.document?.requiredSchema?.tables) ? (app.document.requiredSchema.tables as unknown[]) : [];
    for (const one of tables) {
      const table = one as { ref?: unknown; keep?: { law?: unknown } } | null;
      const law = table?.keep?.law;
      if (typeof table?.ref !== 'string' || typeof law !== 'string' || !(KEPT_BY_LAW_REASONS as readonly string[]).includes(law)) continue;
      const record = records.find((candidate) => candidate.appKey === app.appKey && candidate.ref === table.ref && HELD.has(candidate.state));
      // By the one string its record names it by: a table in a schema of its own that is gone is never its default-schema twin.
      const resolved = record === undefined ? null : tableOf(view, realTableOf(record));
      if (resolved !== null) out.set(resolved.id, { reason: law as KeptByLawReason, app: app.appKey });
    }
  }
  return out;
}

/** Their name and company, from a people row: the company read through its link, by the companies table's own name column. */
async function personOf(db: Kysely<SourceDatabase>, view: SnapshotView, declared: readonly DeclaredPeopleTable[], entry: DeclaredPeopleTable, table: ResolvedTable, row: Row): Promise<{ name: string | null; company: string | null }> {
  const raw = entry.name === null ? null : row[entry.name];
  const name = typeof raw === 'string' && raw.trim() !== '' ? raw.trim() : null;
  let company: string | null = null;
  if (entry.company !== null && row[entry.company] !== null && row[entry.company] !== undefined) {
    const relation = view.model.relations.find((one) => one.through === null && one.from.tableId === table.id && one.from.columns.length === 1 && one.from.columns[0] === entry.company);
    const target = relation === undefined ? null : tableOf(view, relation.to.tableId);
    const companies = target === null ? undefined : declared.find((one) => one.table === target.id && one.name !== null);
    if (relation !== undefined && target !== null && companies !== undefined && relation.to.columns.length === 1) {
      const found = (await db
        .selectFrom(target.id as never)
        .select(sql.ref(companies.name!).as('name') as never)
        .where(sql<boolean>`${sql.ref(relation.to.columns[0]!)} = ${row[entry.company] as never}`)
        .limit(1)
        .execute()) as { name?: unknown }[];
      const value = found[0]?.name;
      company = typeof value === 'string' && value.trim() !== '' ? value.trim() : null;
    }
  }
  return { name, company };
}

function appSource(kind: 'people' | 'copy' | 'outbox', id: string, connectionId: string, table: ResolvedTable, app: string, ref: string, keptByLaw: KeptByLawReason | null): FoundSource {
  return { id, kind, group: kind === 'outbox' ? 'held' : 'gave', connectionId, table: table.id, app, ref, label: table.table.label ?? table.name, keptByLaw, count: 0, keys: [], rows: [] };
}

/** A consent event as the download writes it: no staff id and no hash (what the person reads is who and when). */
function consentRow(event: ConsentEvent): Record<string, unknown> {
  return plainRow({
    id: event.id,
    purpose: event.purpose,
    state: event.state,
    source: event.source,
    detail: event.detail,
    how: event.how,
    note: event.note,
    recordedBy: event.staffLabel,
    wording: event.wording,
    wordingVersion: event.wordingVersion,
    ip: event.ip,
    browser: event.userAgent,
    at: new Date(event.at),
    confirmedAt: event.confirmedAt === null ? null : new Date(event.confirmedAt),
    table: event.person?.table ?? null,
    row: event.person?.key ?? null,
  });
}

/** A tick held for its click, as the download writes it: no hash, the words and where it came from, and the click. */
function confirmationRow(held: ConsentConfirmation): Record<string, unknown> {
  return plainRow({
    id: held.id,
    purpose: held.purpose,
    state: held.state,
    detail: held.detail,
    wording: held.wording.text,
    wordingVersion: held.wording.version,
    language: held.language,
    ip: held.ip,
    browser: held.userAgent,
    tickedAt: new Date(held.tickedAt),
    mailedAt: held.sentAt === null ? null : new Date(held.sentAt),
    confirmedAt: held.confirmedAt === null ? null : new Date(held.confirmedAt),
    confirmedFromIp: held.confirmedIp,
    confirmedFromBrowser: held.confirmedUserAgent,
    table: held.person.table,
    row: held.person.key,
  });
}

/** "Erased person", in the install's own language (or in `locale`): what a name that may not be empty reads from now on. */
export async function erasedNameOf(meta: MetaDb, locale?: string): Promise<string> {
  const { t } = locale === undefined ? await translatorFor(meta, null) : await translatorIn(meta, locale);
  return t('studio:privacy.erasedPerson', { defaultValue: 'Erased person' });
}

/** What an erased person's own words read as where the row stays (a ticket's message), in the install's language. */
export async function removedAtRequestOf(meta: MetaDb): Promise<string> {
  const { t } = await translatorFor(meta, null);
  return t('studio:privacy.removedAtRequest', { defaultValue: "[Removed at the customer's request]" });
}

/**
 * Everything the install keeps about one person (see the header), within
 * `apps` (none: the whole workspace). By a typed address it is the person
 * whose address it is (`whose.ts`), refused when it is no address; a member
 * of staff who may mean somebody else has ticked them first (`people-list.ts`).
 */
export async function findPerson(deps: PrivacyFindDeps, who: string | Person, apps?: AppScope, options: FindOptions = {}): Promise<PersonFound> {
  const asked = typeof who === 'string' ? await personAt(deps, searchAddress(who), apps) : who;
  const { address, rows: named, except, known, phone } = asked;
  const others = new Others();
  const most = options.rowsOnly === true ? TABLE_ROWS_MAX : ROWS_MAX;
  // What is found by an address alone: the whole workspace's, and nobody's without one.
  const everyApp = apps === undefined || apps === null;
  const whole = everyApp && address !== '';
  const { meta, consent } = deps;
  const sources: FoundSource[] = [];
  const lawLinked: LawLinkedRows[] = [];
  const classLinked: LawLinkedRows[] = [];
  const running: StillRunning[] = [];
  const parcelRows: ParcelRow[] = [];
  const appRows: FoundRow[] = [];
  const loggedRows: PersonFound['loggedRows'] = [];
  /** Their copies' rows the erasure empties: their files are read from them (`copyFileIds`). */
  const copyRows: CopyRowFiles[] = [];
  /** …and those a law keeps, that somebody else is on too. */
  const keptRows: CopyRowFiles[] = [];
  const peopleRows: { connectionId: string; table: string; key: string }[] = [];
  /** What their own rows say, as names are compared: a document made out to their company is not made out to somebody else. */
  const ownWords = new Set<string>();
  let person: PersonFound['person'] = null;

  const installed = (await manifestsRepo(meta, NO_SECRETS).list('app')).filter((entry) => entry.row.connectionId !== null && PRESENT.has(entry.row.status) && inScope(apps, entry.row.id));
  const outboxes = await appOutboxesRepo(meta).list();
  const connections = [...new Set(installed.map((entry) => entry.row.connectionId as string))].sort();
  // What a name column already erased reads: it counts as emptied, as the erasure counts it.
  const erasedName = await erasedNameOf(meta);

  for (const connectionId of connections) {
    if (address === '' && phone === undefined && !named.some((one) => one.connectionId === connectionId)) continue;
    let view: SnapshotView;
    try {
      view = await loadSnapshotView(meta, connectionId, { forPrivacy: true });
    } catch {
      continue;
    }
    const onDatabase: AppOnDatabase[] = installed.filter((entry) => entry.row.connectionId === connectionId).map((entry) => ({ appKey: entry.row.manifestKey, document: entry.document as AppOnDatabase['document'] }));
    const declared = (await peopleTablesOf(meta).all(connectionId, view.model)).filter((entry) => everyApp || onDatabase.some((app) => app.appKey === entry.appKey));
    const ownOutboxes = outboxes.filter((one) => one.connectionId === connectionId && onDatabase.some((app) => app.appKey === one.appKey));
    if (declared.length === 0 && ownOutboxes.length === 0) continue;
    const { db } = await deps.manager.data(connectionId);
    const kept = await keptTablesOf(meta, connectionId, onDatabase, view);
    await gatherOthers(others, { meta, connectionId, db, view, declared, except });
    /** The key values of the person's rows, per people table: what a copy's link and an outbox's recipient point at. */
    const keysOf = new Map<string, unknown[]>();
    /** Their rows as found, per people table: their phone numbers are read from them. */
    const rowsOf = new Map<string, Row[]>();
    const logOpened = (table: ResolvedTable, rows: readonly Row[]): void => {
      const subject = table.table.readLog?.subject;
      if (subject !== undefined) {
        for (const row of rows) {
          const whose = row[subject];
          loggedRows.push({ connectionId, tableRef: table.id, rowKey: rowKeyOf(table, row), subjectKey: whose === null || whose === undefined ? null : String(whose) });
        }
      }
    };
    const note = async (table: ResolvedTable, rows: readonly Row[], { copy = false, shared = new Map() }: { copy?: boolean; shared?: ReadonlyMap<string, readonly string[]> } = {}) => {
      const linked = await othersLinked({ db, view, declared, table, rows, keysOf });
      const payer = shared.size + linked.size === 0 ? null : ((await payableProfilesRepo(meta).byTable(connectionId, table.id))?.mapping?.customerEmail ?? null);
      for (const row of rows) {
        const key = rowKeyOf(table, row);
        const isShared = shared.has(key) || linked.has(key);
        const paidBy = payer === null ? null : row[payer];
        appRows.push({
          connectionId,
          table: table.id,
          tableName: table.name,
          label: table.table.label ?? table.name,
          key,
          ...(copy ? { copy } : {}),
          ...(isShared ? { shared: true, elses: [...(shared.get(key) ?? []), ...(linked.get(key) ?? [])] } : {}),
          ...(isShared && typeof paidBy === 'string' && paidBy.includes('@') ? { payer: isAddress(paidBy, address === '' ? (known ?? '') : address) && !others.has(connectionId, table.id, key) } : {}),
        });
      }
      logOpened(table, rows);
    };

    // ── the people tables ───────────────────────────────────────────────────
    for (const entry of declared) {
      const table = tableOf(view, entry.table);
      if (table === null) continue;
      const rows = await ownRowsOf(db, { connectionId, entry, table, address, named, except }, TABLE_ROWS_MAX);
      if (rows.length === 0) continue;
      const found = appSource('people', `people-${entry.appKey}-${entry.ref}`, connectionId, table, entry.appKey, entry.ref, kept.get(table.id)?.reason ?? null);
      for (const row of rows) {
        addFound(found, rowKeyOf(table, row), () => exported(table, row), most);
        peopleRows.push({ connectionId, table: table.id, key: rowKeyOf(table, row) });
        for (const value of Object.values(row)) if (typeof value === 'string' && value.trim() !== '') ownWords.add(sameName(value));
      }
      // Their own row is theirs, whoever it links to.
      for (const row of rows) appRows.push({ connectionId, table: table.id, tableName: table.name, label: table.table.label ?? table.name, key: rowKeyOf(table, row), own: true });
      logOpened(table, rows);
      if (table.primaryKey.length === 1) keysOf.set(table.id, [...(keysOf.get(table.id) ?? []), ...rows.map((row) => row[table.primaryKey[0]!])]);
      rowsOf.set(table.id, [...(rowsOf.get(table.id) ?? []), ...rows]);
      if (person === null && entry.kind === 'people') person = await personOf(db, view, declared, entry, table, rows[0]!);
      if (person?.company) ownWords.add(sameName(person.company));
      sources.push(found);
    }

    // ── their copies on other tables (`copy-rows.ts` says which rows, and which columns) ──
    for (const entry of declared) {
      const owner = tableOf(view, entry.table);
      const pks = owner === null ? [] : (keysOf.get(owner.id) ?? []);
      const ownRows = owner === null ? [] : (rowsOf.get(owner.id) ?? []);
      const copyTables = await theirCopyRows({ db, view, shared: { meta, connectionId }, others: (table, key) => others.has(connectionId, table, key), copies: entry.copies, posted: entry.posted, address, pks, ownRows, ownTable: owner, ownPhone: entry.phone, tableOf: (id) => tableOf(view, id), limit: TABLE_ROWS_MAX, named: namedOn(view, connectionId, named), known });
      for (const { table, copies, rows: all, whole } of copyTables) {
        // On somebody else's row the address is for letters: only a link to one of theirs makes it theirs too.
        const rows = all.filter((theirs) => theirs.links.length > 0 || theirs.tied === true || !others.has(connectionId, table.id, theirs.key));
        if (rows.length === 0) continue;
        const found = appSource('copy', `copy-${entry.appKey}-${entry.ref}-${copies[0]!.ref}`, connectionId, table, entry.appKey, copies[0]!.ref, kept.get(table.id)?.reason ?? null);
        for (const theirs of rows) {
          // Only what is theirs: their copies, their words, and the links to them (the rest of a quote is the business's).
          // A row matched by a link alone, whose copies hold nobody (blank), is still the person's.
          const json = new Set([...theirs.columns].flatMap(([column, role]) => (role === 'json' ? [column] : [])));
          addFound(found, theirs.key, () => exported(table, theirs.row, new Set([...(theirs.shown ?? theirs.columns.keys()), ...theirs.links]), json), most);
        }
        // A table the law keeps stays whole, as the erasure leaves it: every file on its rows is listed, as on a kept row.
        const erased = !kept.has(table.id);
        /** The rows somebody else is on too, or may be, with what their copies there say of them. */
        const shared = new Map<string, string[]>();
        for (const theirs of rows) {
          if (theirs.shared !== true && theirs.numberOnly !== true && theirs.shown === undefined) continue;
          shared.set(theirs.key, copies.flatMap((copy) => (['name', 'email'].includes(copy.holds) && !theirs.columns.has(copy.column) && typeof theirs.row[copy.column] === 'string' ? [String(theirs.row[copy.column])] : [])));
          // On a kept row the files of their own columns are theirs; of the others nothing says so.
          if (!erased) keptRows.push({ connectionId, table, key: theirs.key, row: theirs.row, columns: new Set(theirs.columns.keys()) });
        }
        await note(
          table,
          rows.map((theirs) => theirs.row),
          { copy: erased, shared },
        );
        // Only the columns the erasure empties: a file in one it cannot empty stays, and is not said to go.
        if (erased) for (const theirs of rows) copyRows.push({ connectionId, table, key: theirs.key, row: theirs.row, columns: new Set(theirs.shown ?? (whole === true ? theirs.columns.keys() : erasedColumns(table, theirs.row, theirs.columns, erasedName))) });
        sources.push(found);
      }
    }

    // ── the apps' own outboxes ──────────────────────────────────────────────
    for (const one of ownOutboxes) {
      let definition: Outbox;
      try {
        definition = JSON.parse(one.definition) as Outbox;
      } catch {
        continue;
      }
      const table = tableOf(view, definition.table);
      if (table === null) continue;
      const recipients = tableOf(view, definition.recipient.table);
      const pks = recipients === null ? [] : (keysOf.get(recipients.id) ?? []);
      const conditions = [
        ...(address === '' ? [] : [addressIs(definition.columns.to, address)]),
        ...(pks.length > 0 ? [sql<boolean>`${sql.ref(definition.recipient.via)} in (${sql.join(pks.map((pk) => sql`${pk as never}`))})`] : []),
      ];
      const linked = new Set(pks.map(String));
      const rows = (await rowsWhere(db, table, conditions)).filter((row) => linked.has(String(row[definition.recipient.via])) || (isAddress(row[definition.columns.to], address) && !others.has(connectionId, recipients?.id, row[definition.recipient.via])));
      rows.push(...(await textsTo(db, table, definition, phone, rows, (row) => others.has(connectionId, recipients?.id, row[definition.recipient.via]))));
      if (rows.length === 0) continue;
      const found = appSource('outbox', `outbox-${one.appKey}`, connectionId, table, one.appKey, 'outbox', null);
      for (const row of rows) {
        addFound(found, rowKeyOf(table, row), () => exported(table, row), most);
      }
      await note(table, rows);
      sources.push(found);
    }

    // ── kept-by-law rows that point at them ─────────────────────────────────
    const pointAtThem = async (table: ResolvedTable): Promise<Row[]> => {
      const links = view.model.relations.filter((relation) => relation.through === null && relation.from.tableId === table.id && relation.from.columns.length === 1 && (keysOf.get(relation.to.tableId)?.length ?? 0) > 0);
      if (links.length === 0) return [];
      return rowsWhere(
        db,
        table,
        links.map((relation) => sql<boolean>`${sql.ref(relation.from.columns[0]!)} in (${sql.join(keysOf.get(relation.to.tableId)!.map((pk) => sql`${pk as never}`))})`),
        TABLE_ROWS_MAX,
      );
    };
    // A class's law keeps its rows from the period's end only: what is theirs on one is emptied like anywhere, so those rows are not said to stay.
    for (const [tableId, law] of await classTablesOf(meta, connectionId, onDatabase, view)) {
      const table = tableOf(view, tableId);
      if (table === null || table.primaryKey.length === 0 || kept.has(tableId)) continue;
      const emptied = new Set(sources.flatMap((one) => (one.connectionId === connectionId && one.table === tableId ? one.keys : [])));
      const keys = (await pointAtThem(table)).map((row) => rowKeyOf(table, row)).filter((key) => !emptied.has(key));
      if (keys.length > 0) classLinked.push({ connectionId, table: table.id, app: law.app, label: table.table.label ?? table.name, reason: law.reason, count: keys.length, keys });
    }
    for (const app of onDatabase) {
      const classes = app.document?.recordClasses ?? [];
      if (classes.length === 0) continue;
      const names = await appTablesRepo(meta).realNames(connectionId, app.appKey);
      const found = await stillRunning({
        classes,
        table: (ref) => (names[ref] === undefined ? null : tableOf(view, names[ref])),
        rowsOf: async (table, column) => {
          const to = view.model.relations.find((relation) => relation.through === null && relation.from.tableId === table.id && relation.from.columns.length === 1 && relation.from.columns[0] === column)?.to.tableId;
          const keys = to === undefined ? [] : (keysOf.get(to) ?? []);
          return keys.length === 0 ? [] : rowsWhere(db, table, [sql<boolean>`${sql.ref(column)} in (${sql.join(keys.map((key) => sql`${key as never}`))})`]);
        },
        now: Date.now(),
        zone: (await connectionTenantConfig(meta, connectionId))?.timezone ?? 'UTC',
      });
      for (const { table, count } of found) running.push({ connectionId, table: table.id, app: app.appKey, label: table.table.label ?? table.name, count });
    }
    for (const [tableId, law] of kept) {
      const table = tableOf(view, tableId);
      if (table === null) continue;
      const rows = await pointAtThem(table);
      if (rows.length === 0) continue;
      lawLinked.push({ connectionId, table: table.id, app: law.app, label: table.table.label ?? table.name, reason: law.reason, count: rows.length, keys: rows.map((row) => rowKeyOf(table, row)) });
      // Their invoice's rendered document and its payment are theirs too, unless it is somebody else's as well.
      await note(table, rows);
    }

    // ── orders with a parcel booked that point at them by a key alone ───────
    // Such an order is not theirs to empty, but the label printed for it shows their name and address.
    for (const tableId of await shippingBookingsRepo(meta).tablesOn(connectionId)) {
      if (kept.has(tableId)) continue;
      const table = tableOf(view, tableId);
      if (table === null) continue;
      const links = view.model.relations.filter((relation) => relation.through === null && relation.from.tableId === tableId && relation.from.columns.length === 1 && (keysOf.get(relation.to.tableId)?.length ?? 0) > 0);
      if (links.length === 0) continue;
      const rows = await rowsWhere(
        db,
        table,
        links.map((relation) => sql<boolean>`${sql.ref(relation.from.columns[0]!)} in (${sql.join(keysOf.get(relation.to.tableId)!.map((pk) => sql`${pk as never}`))})`),
        TABLE_ROWS_MAX,
      );
      const linked = await othersLinked({ db, view, declared, table, rows, keysOf });
      for (const row of rows) parcelRows.push({ connectionId, table: table.id, tableName: table.name, label: table.table.label ?? table.name, key: rowKeyOf(table, row), ...(linked.has(rowKeyOf(table, row)) ? { shared: true } : {}) });
    }
  }

  // ── consent and the do-not-email list, through the consent door ─────────
  const events = new Map<string, ConsentEvent>();
  // By the address alone, only for the whole workspace: such a row is no app's.
  if (whole) for (const one of await consent.history({ address }, { limit: 500 })) if (!others.has(one.person?.connectionId, one.person?.table, one.person?.key)) events.set(one.id, one);
  for (const row of peopleRows) {
    for (const one of await consent.history({ person: row }, { limit: 500 })) events.set(one.id, one);
  }
  if (events.size > 0) {
    const ordered = [...events.values()].sort((a, b) => b.at - a.at || b.id.localeCompare(a.id));
    sources.push({ id: 'consent', kind: 'consent', group: 'agreed', connectionId: null, table: null, app: null, ref: null, label: null, keptByLaw: null, count: ordered.length, keys: ordered.map((one) => one.id), rows: ordered.map(consentRow) });
  }
  // A tick of theirs held for its click in a mail (any state): the address and the network address it came from.
  const held = new Map<string, ConsentConfirmation>();
  if (whole) for (const one of await consent.confirmations.listFor({ address })) if (!others.has(one.person.connectionId, one.person.table, one.person.key)) held.set(one.id, one);
  for (const row of peopleRows) for (const one of await consent.confirmations.listFor({ person: row })) held.set(one.id, one);
  if (held.size > 0) {
    const ordered = [...held.values()].sort((a, b) => b.tickedAt - a.tickedAt || b.id.localeCompare(a.id));
    sources.push({ id: 'consent-confirmations', kind: 'consent-confirmations', group: 'agreed', connectionId: null, table: null, app: null, ref: null, label: null, keptByLaw: null, count: ordered.length, keys: ordered.map((one) => one.id), rows: ordered.map(confirmationRow) });
  }
  const stopped = [whole ? await consent.stop.entryFor(address) : null].filter((entry) => entry !== null);
  if (stopped.length > 0) {
    sources.push({
      id: 'stop-list',
      kind: 'stop-list',
      group: 'agreed',
      connectionId: null,
      table: null,
      app: null,
      ref: null,
      label: null,
      keptByLaw: null,
      count: stopped.length,
      keys: stopped.map((entry) => entry.id),
      rows: stopped.map((entry) => plainRow({ address: entry.address, reason: entry.reason, origin: entry.origin, addedAt: new Date(entry.addedAt), addedBy: entry.addedBy?.label ?? null })),
    });
  }

  if (options.rowsOnly === true) return { address, person, sources, unsure: [], lawLinked, classLinked, running, loggedRows, parcelRows };

  // ── what they hold on an add-on's table ──────────────────────────────────
  if (address !== '' || named.some((one) => one.as !== undefined)) {
    const holds = await findHeld(deps, asked, apps ?? null);
    // What happened to a card may be a copy of theirs too (`holdsPeople`): one row, listed once, as what goes.
    const listed = new Set(sources.filter((one) => one.kind === 'copy').flatMap((one) => one.keys.map((key) => `${one.connectionId ?? ''}\u0000${one.table ?? ''}\u0000${key}`)));
    for (const one of holds.sources) {
      const twice = one.held === 'trail' ? one.keys.map((key) => listed.has(`${one.connectionId ?? ''}\u0000${one.table ?? ''}\u0000${key}`)) : [];
      if (!twice.includes(true)) sources.push(one);
      else if (twice.includes(false)) sources.push({ ...one, count: one.count - twice.filter(Boolean).length, keys: one.keys.filter((_, k) => !twice[k]), rows: one.rows.filter((_, k) => !twice[k]) });
    }
    appRows.push(...holds.rows);
    loggedRows.push(...holds.logged);
    if (person === null && holds.name !== null) person = { name: holds.name, company: null };
  }

  // ── the forms add-ons: their answers, and the invitations sent to them ───
  const forms = whole ? await formSources(await findFormRows(deps, address, ROWS_MAX)) : [];
  sources.push(...forms);
  if (person === null) {
    // Nobody's row names them: the name an answer of theirs gave, when one did.
    const named = forms.filter((one) => one.kind === 'form-answers').flatMap((one) => one.rows).map((row) => row['name']).find((name): name is string => typeof name === 'string' && name.trim() !== '');
    if (named !== undefined) person = { name: named.trim(), company: null };
  }

  // ── the chat add-ons: by the address typed, and by the rows of theirs a chat became ──
  const theirs: TheirRow[] = sources.filter((source) => (source.kind === 'people' || source.kind === 'copy') && source.connectionId !== null && source.table !== null).flatMap((source) => source.keys.map((key) => ({ connectionId: source.connectionId!, table: source.table!, key })));
  const chats = everyApp ? chatSources(await findChatRows(deps, address, theirs, ROWS_MAX, others)) : [];
  sources.push(...chats);
  if (person === null) {
    const named = chats.filter((one) => one.kind === 'chat-conversations').flatMap((one) => one.rows).map((row) => row['name']).find((name): name is string => typeof name === 'string' && name.trim() !== '');
    if (named !== undefined) person = { name: named.trim(), company: null };
  }

  // ── the reviews add-ons: the reviews their people rows left, within the apps searched ──
  sources.push(...(await reviewSources(deps, peopleRows, apps ?? null, ROWS_MAX)));

  // ── "Pages they saw": the visitors joined to their address, and the pages each saw ──
  if (whole && deps.secret !== undefined) sources.push(...pageVisitSources(await findPageVisits(meta, deps.secret, address, ROWS_MAX)));
  // ── what they looked at while signed in as a customer: kept under their own rows ──
  sources.push(...customerActivitySources(await findCustomerActivity(meta, theirs, ROWS_MAX)));
  // ── the people a source found: by the rows of theirs, and by the address their tell mails went to ──
  if (whole || named.length > 0) sources.push(...foundPeopleSources(await findFoundPeopleRows(deps, whole ? address : '', theirs, ROWS_MAX, others)));

  // ── the customer surfaces their address was invited to: each invitation is the membership ──
  if (whole && deps.secret !== undefined) sources.push(...(await surfaceInviteSources(meta, deps.secret, address)));

  // ── what Adminium keeps itself ────────────────────────────────────────────
  const papers = peopleRows.length === 0 ? undefined : await papersOf({ meta, manager: deps.manager, viewOf: async (connectionId) => await loadSnapshotView(meta, connectionId, { forPrivacy: true }).catch(() => null) }, peopleRows);
  const kept = await findInMeta(meta, address, appRows, { papers, byAddress: whole, copyFiles: await copyFileIds(meta, [...copyRows, ...keptRows]), parcelRows, others, name: person?.name ?? null, also: ownWords, known });
  sources.push(...kept.filter((one) => one.unsure !== true));

  return { address, person, sources, unsure: kept.filter((one) => one.unsure === true), lawLinked, classLinked, running, loggedRows, parcelRows };
}

/** The rows named on this database, by their table's id, but for those two people may be on (`held-who.ts`). */
export const namedOn = (view: SnapshotView, connectionId: string, named: readonly RowTarget[]): { table: string; key: string }[] =>
  named.flatMap((one) => (one.connectionId !== connectionId || one.as !== undefined ? [] : [{ table: tableOf(view, one.table)?.id ?? one.table, key: one.key }]));

/** The texts an app's outbox sent to a number, less those found already and those to somebody else's row. */
export async function textsTo(db: Kysely<SourceDatabase>, table: ResolvedTable, definition: Outbox, phone: PhoneTarget | undefined, found: readonly Row[], elses: (row: Row) => boolean): Promise<Row[]> {
  if (phone === undefined || !table.columns.has(definition.columns.to)) return [];
  const seen = new Set(found.map((row) => rowKeyOf(table, row)));
  const out: Row[] = [];
  for (const pk of await findRowsByPhone({ db, table, column: definition.columns.to, ...phone })) {
    const key = rowKeyOf(table, pk);
    if (!seen.has(key)) out.push(...(await rowsByKey(db, table, key)).filter((row) => !elses(row)));
  }
  return out;
}

/** A person's own rows of one people table: those known by the address, and those named by key. Each once, compared again as the address is kept. */
export async function ownRowsOf(db: Kysely<SourceDatabase>, input: { connectionId: string; entry: DeclaredPeopleTable; table: ResolvedTable; address: string; named: readonly RowTarget[]; except: readonly RowTarget[] }, limit: number | null = null): Promise<Row[]> {
  const { connectionId, entry, table, address } = input;
  const column = keyColumnOf(entry);
  const somebodyElses = (row: Row): boolean => input.except.some((one) => sameRow(one, { connectionId, table: table.id, key: rowKeyOf(table, row) }));
  const out = address === '' || column === null || !table.columns.has(column) ? [] : (await rowsWhere(db, table, [addressIs(column, address)], limit)).filter((row) => isAddress(row[column], address) && !somebodyElses(row));
  const seen = new Set(out.map((row) => rowKeyOf(table, row)));
  for (const one of input.named) {
    if (!sameRow(one, { connectionId, table: table.id, key: one.key }) || seen.has(one.key)) continue;
    out.push(...(await rowsByKey(db, table, one.key)));
    seen.add(one.key);
  }
  return out;
}

/**
 * The customer surfaces an address was invited to, by the keyed hash of the
 * address (`adminium_surface_members`): one row per invitation, which is the
 * person's place in that surface's group. An erasure takes every one.
 */
export async function surfaceInviteSources(meta: MetaDb, secret: string, address: string): Promise<FoundSource[]> {
  const invites = await surfaceMembersRepo(meta).findByAddress(hashAddress(addressKey(secret), address));
  if (invites.length === 0) return [];
  const installs = await meta.db
    .selectFrom('adminium_manifests')
    .select(['id', 'manifestKey', 'instanceSlug'])
    .where('id', 'in', [...new Set(invites.map((one) => one.installId))])
    .execute();
  const appOf = (installId: string) => {
    const install = installs.find((one) => one.id === installId);
    return install === undefined ? null : install.instanceSlug === '' ? install.manifestKey : `${install.manifestKey}~${install.instanceSlug}`;
  };
  return [
    {
      id: 'surface-invites',
      kind: 'surface-invites',
      group: 'held',
      connectionId: null,
      table: null,
      app: null,
      ref: null,
      label: null,
      keptByLaw: null,
      count: invites.length,
      keys: invites.slice(0, ROWS_MAX).map((one) => one.id),
      rows: invites.slice(0, ROWS_MAX).map((one) => ({ app: appOf(one.installId), surface: one.surface, email: one.email, invitedAt: new Date(one.invitedAt).toISOString() })),
    },
  ];
}
