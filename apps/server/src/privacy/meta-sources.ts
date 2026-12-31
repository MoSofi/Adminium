// SPDX-License-Identifier: MIT
/**
 * WHERE ADMINIUM ITSELF KEEPS A PERSON: the meta store's own copies, found by
 * the person's address and by the rows of theirs the app tables gave.
 *
 *   - campaign mail: the send ledger keeps a copy of the address and the name
 *     of every recipient of a campaign; a row of an app table is found by it
 *     too, whatever address it was sent to;
 *   - a campaign's failure list (`{to, error}`);
 *   - rendered documents (a quote, an invoice): those drawn for them
 *     (`documentIsTheirs`);
 *   - designer invoices whose body holds their address;
 *   - payments of one of their rows, or of one of their documents; and the
 *     payment services' own messages holding their address;
 *   - the rules' run history: a run started by one of their rows, or whose
 *     trigger holds their address;
 *   - notifications to staff about one of their rows, or naming their address;
 *   - files attached to one of their rows; of a row that is theirs only as a
 *     copy, the files of their copies alone (`copyFileIds`), as the erasure
 *     takes them;
 *   - parcels booked for one of their orders, and whether a label is held.
 *     A label file is listed here and not under files.
 *
 * Addresses are compared as `normaliseAddress` spells them (trimmed, lower
 * case), never as the stop list folds them (`+tag`, Gmail's dots): that
 * would hand one person's data to another. A JSON store is narrowed in SQL
 * by a plain text match and then checked string by string here
 * (`holdsAddress`), so `xmarta@…` never stands for `marta@…`.
 *
 * ONLY WHAT IS THEIRS. A row may be somebody else's too (a quote for Ben that
 * Marta signs), and a text may only mention the address. What such a row has
 * in these stores is theirs where it says so itself: a document made out to
 * them, a payment they were asked for, a notice that names them and nobody
 * else. A document is asked whom its row belonged to when it was drawn
 * (`papers.ts`): the row may have gone to somebody else since. A document's
 * file goes with the document. Where nothing tells, it is
 * counted apart (`unsure`), by its number or its record alone, for somebody
 * to look at: no download holds it.
 *
 * Every store is read a batch at a time, in id order.
 *
 * A request narrowed to some apps (`byAddress: false`) reads only what is
 * kept about the rows found there: a store matched by the address alone (a
 * campaign's failure list, a designer invoice, a payment service's message,
 * a send, a document, a run or a notification that only names the address)
 * is no app's, and is left to whoever manages privacy for the whole
 * workspace.
 */
import { sql, type RawBuilder } from 'kysely';
import { SHIPPING_LABEL_FILE_KIND, escapeLikeBang, originalDuesRepo, readJson, type DocumentClaim, type MetaDb } from '@adminium/meta';

import { filesOf } from '../documents/files.js';
import { normaliseAddress } from '../public-api/claim-code.js';
import type { Others } from './others.js';
import type { Papers } from './papers.js';
import type { FoundSource } from './types.js';
import { holdsAddress, isAddress, jsonHoldsAddress, plainRow, plainValue, sameName } from './values.js';

/** A row of an app table found to be the person's (their row, a copy of them, their outbox mail). */
export interface FoundRow {
  connectionId: string;
  /** The table's snapshot id, and its bare name (stores keep either). */
  table: string;
  tableName: string;
  key: string;
  /** A row of theirs only as a copy (a design's version): its files are the ones `copyFileIds` says, never every file attached to it. */
  copy?: boolean;
  /** Their own row of a people table: theirs, whoever it links to. */
  own?: boolean;
  /** Somebody else is on the row too (a quote for Ben that Marta signs): what is kept about it may be theirs. */
  shared?: boolean;
  /** The names and addresses of the others on a shared row, as far as they are known: a text that says one is not the person's alone. */
  elses?: readonly string[];
  /** Whether the person is who a shared row's payments are asked of, where its app says who that is. */
  payer?: boolean;
  /** What its table is called, for a list that names the row. */
  label?: string;
}

/** How many rows of one store are read at a time. */
const BATCH = 500;
/** The most rows one source keeps for the download; the count goes on past it. */
export const ROWS_MAX = 2_000;

/** One row more of a source: counted whatever happens, kept for the download while there is room. */
export function addFound(source: Pick<FoundSource, 'count' | 'keys' | 'rows'>, key: string, row: () => Record<string, unknown>, most: number = ROWS_MAX): void {
  source.count += 1;
  if (source.keys.length >= most) return;
  source.keys.push(key);
  source.rows.push(row());
}

/** LIKE's wildcards escaped with `!`, named in the query's ESCAPE clause (the one spelling all three engines read alike). */
/** `%…%` with the pattern's own wildcards taken literally; the query says `escape '!'`. */
function likeOf(text: string): string {
  return `%${escapeLikeBang(text)}%`;
}

/** A JSON (or text) column as lower-case text, as each engine spells the cast. */
function lowerText(meta: MetaDb, column: string): RawBuilder<string> {
  const ref = sql.ref(column);
  if (meta.dialect === 'postgres') return sql<string>`lower(cast(${ref} as text))`;
  if (meta.dialect === 'mysql') return sql<string>`lower(cast(${ref} as char))`;
  return sql<string>`lower(${ref})`;
}

/** `column` holds any of `needles` as plain text. */
export function holdsAny(meta: MetaDb, column: string, needles: readonly string[]): RawBuilder<boolean> {
  return sql<boolean>`(${sql.join(
    needles.map((needle) => sql`${lowerText(meta, column)} like ${likeOf(needle.toLowerCase())} escape '!'`),
    sql` or `,
  )})`;
}

/** A record reference (`{connectionId, table, pk}`) as its row key: the value of a one-column key, else the JSON tuple. */
function refKey(pk: unknown): string | null {
  if (pk === null || typeof pk !== 'object') return null;
  const values = Object.values(pk as Record<string, unknown>);
  if (values.length === 0) return null;
  return values.length === 1 ? String(values[0]) : JSON.stringify(values);
}

function source(kind: FoundSource['kind'], group: FoundSource['group']): FoundSource {
  return { id: kind, kind, group, connectionId: null, table: null, app: null, ref: null, label: null, keptByLaw: null, count: 0, keys: [], rows: [] };
}

function add(found: FoundSource, key: string, row: Record<string, unknown>): void {
  found.count += 1;
  if (found.keys.length < ROWS_MAX) {
    found.keys.push(key);
    found.rows.push(row);
  }
}

/** All that is known of one row, whichever way and however often it was found. */
interface Standing {
  own: boolean;
  shared: boolean;
  /** Found as more than a copy: every file on it is listed. */
  whole: boolean;
  elses: Set<string>;
  payer: boolean | null;
  /** What was decided of the documents made of it. */
  documents: (boolean | null)[];
}

/** The found rows by `connection, table, row` (the table by its id and by its name), a row found twice as one: somebody else's too when either says so. */
function standings(rows: readonly FoundRow[]): Map<string, Standing> {
  const out = new Map<string, Standing>();
  for (const row of rows) {
    const keys = [row.table, row.tableName].map((table) => `${row.connectionId}\u0000${table}\u0000${row.key}`);
    const held = out.get(keys[0]!) ?? { own: false, shared: false, whole: false, elses: new Set<string>(), payer: null, documents: [] };
    held.own ||= row.own === true;
    held.shared ||= row.shared === true;
    held.whole ||= row.copy !== true;
    held.payer ??= row.payer ?? null;
    for (const one of row.elses ?? []) held.elses.add(one.includes('@') ? normaliseAddress(one) : one);
    for (const key of keys) out.set(key, held);
  }
  return out;
}

const standingOf = (index: ReadonlyMap<string, Standing>, connectionId: unknown, table: unknown, key: unknown): Standing | undefined =>
  typeof connectionId === 'string' && typeof table === 'string' && key !== null && key !== undefined ? index.get(`${connectionId}\u0000${table}\u0000${String(key)}`) : undefined;

/** The fields of a document that say whom it is made out to: the customer's, or a purchase order's supplier. */
const PARTY_FIELD = /^(customer|supplier)/;
/** Those of them that hold a name: of the company, or of the person there. */
const PARTY_NAME_FIELD = /(Name|Contact)$/;
/** How many of the things to look at are named. */
const NAMES_MAX = 20;

/** Who is looked for, as a text or a document may name them. */
export interface Named {
  address: string;
  name: string | null;
  /** What else their own rows say of them (their company), which a document may be made out to. */
  also?: ReadonlySet<string>;
}

/** An address, wherever one stands in a text. */
const ADDRESS = /[^\s@<>()[\]{},;:"']+@[^\s@<>()[\]{},;:"']+/gu;
/** The letters and digits of a text, a space between its words. */
const words = (text: string): string => ` ${sameName(text.replace(/[^\p{L}\p{N}]+/gu, ' '))} `;

/** Whether their name says that it is them: they have one, and nobody else on the row has the same (a father and a son). */
const nameTells = (person: Named, elses: readonly string[]): boolean => words(person.name ?? '').trim() !== '' && !elses.some((one) => words(one) === words(person.name ?? ''));

/** Whether a text is about this person and nobody else, as far as it says: it has their address or their name, and no other address and none of the others' names. */
export function namesOnly(text: string, person: Named, elses: readonly string[] = [], addressIsElses = false): boolean {
  const isAddressed = person.address !== '' && !addressIsElses && holdsAddress(text, person.address);
  // An address may be spelled like the name, and is no name.
  const isNamed = person.name !== null && nameTells(person, elses) && words(text.replace(ADDRESS, ' ')).includes(words(person.name));
  if (!isAddressed && !isNamed) return false;
  if (namesAnother(text, person)) return false;
  return !elses.some((one) => words(one).trim() !== '' && words(text).includes(words(one).trim()) && sameName(one) !== sameName(person.name));
}

/** Whether a text holds an address that isn't this person's. */
const namesAnother = (text: string, person: Named): boolean => [...text.matchAll(ADDRESS)].some(([one]) => person.address === '' || !holdsAddress(one, person.address));

/** Whether a value holds an address at all. */
const holdsAnyAddress = (value: unknown): boolean =>
  typeof value === 'string' ? /[^\s@]@[^\s@]/.test(value) : value !== null && typeof value === 'object' && Object.values(value).some(holdsAnyAddress);

/**
 * Whether a document was drawn for this person: true, false (for somebody
 * else), or null where nothing says so. `on`: whose row it was made of.
 * `alone`, theirs and nobody else's; `shared`, theirs and somebody else's;
 * `none`, not known as theirs. What the document says of its customer comes
 * first: their address (unless it is known to serve somebody else there), or
 * their name. `elses`, the names and addresses of the others on the row: with
 * the same name, or with the address it is made out to, the name says nothing.
 */
export function documentIsTheirs(subject: unknown, person: Named, on: 'alone' | 'shared' | 'none', addressIsElses = false, elses: readonly string[] = []): boolean | null {
  const fields = (subject as { fields?: unknown } | null)?.fields;
  const party = Object.entries(fields !== null && typeof fields === 'object' ? fields : {}).filter(([field]) => PARTY_FIELD.test(field));
  const nameOf = party.flatMap(([field, value]) => (PARTY_NAME_FIELD.test(field) && typeof value === 'string' && sameName(value) !== '' ? [sameName(value)] : []));
  const isNamed = sameName(person.name) !== '' && nameOf.includes(sameName(person.name));
  const isTheirAddress = person.address !== '' && !addressIsElses && party.some(([, value]) => jsonHoldsAddress(value, person.address));
  if (isTheirAddress) return true;
  const isToAnother = party.some(([, value]) => holdsAnyAddress(value) && !(person.address !== '' && jsonHoldsAddress(value, person.address)));
  // An address they had before, on a paper in their name: theirs, unless it may be the other one's.
  if (on === 'alone' && isNamed) return true;
  if (on === 'shared' && isNamed) return nameTells(person, elses) && !(isToAnother && (elses.length === 0 || elses.some((one) => party.some(([, value]) => jsonHoldsAddress(value, one))))) ? true : null;
  if (on === 'alone') return isToAnother ? null : true;
  if (person.address !== '' && !addressIsElses && jsonHoldsAddress(subject, person.address)) return null;
  // Made out to somebody of another name and address: not theirs, whoever else is on the row.
  return on === 'none' || (isToAnother && nameOf.length > 0) ? false : null;
}

/** Whether what a document says of its customer is their name, or somebody else's: `also`, one their own rows say, which others may have too. */
function namedOn(subject: unknown, person: Named): 'theirs' | 'also' | 'others' | 'nobody' {
  const fields = (subject as { fields?: unknown } | null)?.fields;
  const names = Object.entries(fields !== null && typeof fields === 'object' ? fields : {}).flatMap(([field, value]) => (PARTY_FIELD.test(field) && PARTY_NAME_FIELD.test(field) && typeof value === 'string' && sameName(value) !== '' ? [sameName(value)] : []));
  if (sameName(person.name) !== '' && names.includes(sameName(person.name))) return 'theirs';
  if (names.length === 0) return 'nobody';
  return names.every((name) => person.also?.has(name) === true) ? 'also' : 'others';
}

/**
 * The same for a document whose row was asked whom it belonged to when it was
 * drawn (`papers.ts`), of a row that is theirs alone now, or not theirs at all.
 * A different name alone decides nothing: people are renamed.
 */
export function drawnForThem(subject: unknown, person: Named, on: 'alone' | 'none', was: 'theirs' | 'others' | 'unknown', byPrint: boolean | null): boolean | null {
  if (was === 'theirs') return true;
  const named = namedOn(subject, person);
  if (on === 'none') return byPrint === false && was === 'unknown' && named === 'theirs' ? null : byPrint;
  if (was === 'unknown') return byPrint === true && named === 'others' && documentIsTheirs(subject, person, 'none') !== true ? null : byPrint;
  // Somebody else's then: theirs only where it is made out to their own address.
  return documentIsTheirs(subject, person, 'none') === true ? true : named === 'theirs' ? null : false;
}

/** Whether a row's image is this person's, as far as it says: a field of it is their address, and it holds no other. */
function isRowOf(image: unknown, person: Named): boolean {
  if (image === null || typeof image !== 'object') return false;
  return Object.values(image).some((value) => isAddress(value, person.address)) && !namesAnother(JSON.stringify(image), person);
}

/** Every row of `table` matching `where`, a batch at a time in id order. */
async function* batches<T extends { id: string }>(read: (after: string | null) => Promise<T[]>): AsyncGenerator<T[]> {
  let after: string | null = null;
  for (;;) {
    const rows = await read(after);
    if (rows.length === 0) return;
    yield rows;
    if (rows.length < BATCH) return;
    after = rows.at(-1)!.id;
  }
}

/** The meta store's sources for one person (see the header), and after them those that may be somebody else's (`unsure`). Only sources with something in them are answered. */
export async function findInMeta(meta: MetaDb, address: string, rows: readonly FoundRow[], options: { byAddress?: boolean; copyFiles?: readonly string[]; parcelRows?: readonly FoundRow[]; others?: Others; name?: string | null; known?: string | undefined; also?: ReadonlySet<string>; papers?: Papers | undefined } = {}): Promise<FoundSource[]> {
  const { db } = meta;
  const byAddress = options.byAddress !== false;
  // Matched by the address alone: only for the whole workspace.
  // …and never what is about somebody else's row, which the address only stands on.
  const addressOf = (matches: boolean, connectionId?: unknown, table?: unknown, key?: unknown): boolean => byAddress && matches && options.others?.has(connectionId, table, key) !== true;
  const index = standings(rows);
  // With no address to search by, the one they are known by still says which document is theirs.
  const person: Named = { address: address === '' ? (options.known ?? '') : address, name: options.name ?? null, ...(options.also === undefined ? {} : { also: options.also }) };
  const isElses = (connectionId: unknown, table: unknown, key: unknown): boolean => options.others?.has(connectionId, table, key) === true;
  /** Whether a row is somebody else's too. */
  const isShared = (row: Standing, connectionId: unknown, table: unknown, key: unknown): boolean => !row.own && (row.shared || isElses(connectionId, table, key));
  const tableLabels = new Map([...rows, ...(options.parcelRows ?? [])].flatMap((row) => [row.table, row.tableName].map((table) => [`${row.connectionId}\u0000${table}`, row.label ?? row.tableName])));
  const unsure = new Map<FoundSource['kind'], FoundSource>();
  /** One more that may be somebody else's: counted and named, with nothing of what it says. */
  const doubt = (kind: FoundSource['kind'], group: FoundSource['group'], id: string, number: unknown, connectionId?: unknown, table?: unknown, key?: unknown, original = false): void => {
    const held: FoundSource = unsure.get(kind) ?? { ...source(kind, group), id: `${kind}-unsure`, unsure: true, names: [] };
    unsure.set(kind, held);
    held.count += 1;
    if (original) held.originals = (held.originals ?? 0) + 1;
    if (held.keys.length < ROWS_MAX) held.keys.push(id);
    const record = typeof table === 'string' && key !== null && key !== undefined && key !== '' ? `${tableLabels.get(`${String(connectionId)}\u0000${table}`) ?? table} ${String(key)}` : null;
    const name = typeof number === 'string' && number !== '' ? number : record;
    if (name !== null && held.names!.length < NAMES_MAX && !held.names!.includes(name)) held.names!.push(name);
  };
  const tables = [...new Set(rows.flatMap((row) => [row.table, row.tableName]))];
  const out: FoundSource[] = [];

  // ── campaign mail: the send ledger ────────────────────────────────────────
  const sends = source('campaign-mail', 'held');
  const people = rows;
  if (byAddress || people.length > 0) for await (const batch of batches((after) => {
    let query = db
      .selectFrom('adminium_email_sends')
      .select(['id', 'runId', 'address', 'name', 'language', 'connectionId', 'personTable', 'personKey', 'state', 'reason', 'sentAt', 'clicks', 'createdAt'])
      .where((eb) =>
        eb.or([
          ...(byAddress ? [eb(sql<string>`lower(trim(${sql.ref('address')}))`, '=', address)] : []),
          ...(people.length === 0
            ? []
            : [eb.and([eb('connectionId', 'in', [...new Set(people.map((row) => row.connectionId))]), eb('personTable', 'in', tables), eb('personKey', 'in', [...new Set(people.map((row) => row.key))])])]),
        ]),
      );
    if (after !== null) query = query.where('id', '>', after);
    return query.orderBy('id', 'asc').limit(BATCH).execute();
  })) {
    for (const row of batch) {
      const on = standingOf(index, row.connectionId, row.personTable, row.personKey);
      if (on === undefined && !addressOf(isAddress(row.address, address), row.connectionId, row.personTable, row.personKey)) continue;
      if (on !== undefined && isShared(on, row.connectionId, row.personTable, row.personKey)) {
        const elses = [...on.elses];
        const isAddressed = person.address !== '' && isAddress(row.address, person.address) && !isElses(row.connectionId, row.personTable, row.personKey);
        const isNamed = nameTells(person, elses) && sameName(row.name) === sameName(person.name) && elses.length > 0 && !elses.some((one) => isAddress(row.address, one));
        if (!isAddressed && !isNamed) {
          // Sent to somebody of another name and address: not theirs.
          const isToAnother = row.address !== '' && sameName(row.name) !== '' && sameName(person.name) !== '' && sameName(row.name) !== sameName(person.name);
          if (!isToAnother) doubt('campaign-mail', 'held', row.id, null, row.connectionId, row.personTable, row.personKey);
          continue;
        }
      }
      add(sends, row.id, plainRow({ ...row, connectionId: undefined, personTable: undefined, personKey: undefined }));
    }
  }
  out.push(sends);

  // ── a campaign's failure list ─────────────────────────────────────────────
  const failures = source('campaign-failures', 'held');
  if (byAddress) for await (const batch of batches((after) => {
    let query = db.selectFrom('adminium_email_runs').select(['id', 'failures', 'startedAt']).where(holdsAny(meta, 'failures', [address]));
    if (after !== null) query = query.where('id', '>', after);
    return query.orderBy('id', 'asc').limit(BATCH).execute();
  })) {
    for (const run of batch) {
      const list = readJson<unknown>(run.failures);
      if (!Array.isArray(list)) continue;
      list.forEach((item, at) => {
        const to = (item as { to?: unknown } | null)?.to;
        if (isAddress(to, address)) add(failures, `${run.id}#${String(at)}`, { runId: run.id, startedAt: plainValue(run.startedAt), to, error: (item as { error?: unknown }).error ?? null });
      });
    }
  }
  out.push(failures);

  // ── rendered documents ────────────────────────────────────────────────────
  const documents = source('documents', 'held');
  const documentIds: string[] = [];
  const doubtfulIds: string[] = [];
  /** What was decided of the document each file is of. */
  const fileOf = new Map<string, boolean | null>();
  const { papers } = options;
  // …and of the rows that lead to them, or did when a document of one was drawn.
  const paperTables = [...new Set([...tables, ...(papers?.tables ?? [])])];
  if (byAddress || paperTables.length > 0) for await (const batch of batches((after) => {
    let query = db
      .selectFrom('adminium_documents')
      .select(['id', 'profileId', 'claim', 'addOnKey', 'kind', 'connectionId', 'entity', 'entityTable', 'entityId', 'subject', 'number', 'fileId', 'htmlFileId', 'xmlFileId', 'status', 'delivery', 'locale', 'format', 'renderedAt', 'sentAt', 'voidedAt', 'createdAt', 'originalFormat', 'clearedAt'])
      .where((eb) => eb.or([...(byAddress ? [holdsAny(meta, 'subject', [address])] : []), ...(paperTables.length === 0 ? [] : [eb('entityTable', 'in', paperTables)])]));
    if (after !== null) query = query.where('id', '>', after);
    return query.orderBy('id', 'asc').limit(BATCH).execute();
  })) {
    for (const row of batch) {
      const subject = readJson<unknown>(row.subject);
      // A document names its row by its whole key (`id=3`), where a person's rows are known by the value alone.
      const entity = readJson<{ table: string; pk: Record<string, unknown> } | null>(row.entity);
      const key = refKey(entity?.pk);
      const on = standingOf(index, row.connectionId, row.entityTable, key);
      const isMentioned = addressOf(jsonHoldsAddress(subject, address), row.connectionId, row.entityTable, key);
      const claim = readJson<DocumentClaim | null>(row.claim);
      // Of a row somebody else is on too, what it says decides as it does for the row.
      const named = namedOn(subject, person);
      // One that prints somebody else's name is not looked up in the log unless its row is theirs.
      const isNamed = named !== 'others';
      // An original keeps the one it was issued to, so it is asked also where others are on its row.
      const isIssued = claim?.holders?.issued?.to !== undefined;
      const isAsked = papers !== undefined && (isIssued || (on === undefined ? claim?.holders !== undefined || isNamed : !isShared(on, row.connectionId, row.entityTable, key)));
      const was = isAsked ? await papers.whose({ id: row.id, profileId: row.profileId, connectionId: row.connectionId, entity, claim, createdAt: Number(row.createdAt) }, { log: on !== undefined || isNamed, another: named === 'others' && documentIsTheirs(subject, person, 'none') !== true }) : null;
      if (on === undefined && !isMentioned && (was === null || was === 'others' || (was === 'unknown' && named !== 'theirs'))) continue;
      const byPrint = documentIsTheirs(subject, person, on === undefined ? 'none' : isShared(on, row.connectionId, row.entityTable, key) ? 'shared' : 'alone', isElses(row.connectionId, row.entityTable, key), on === undefined ? [] : [...on.elses]);
      const theirs = was === null ? byPrint : drawnForThem(subject, person, on === undefined ? 'none' : 'alone', was, byPrint);
      on?.documents.push(theirs);
      for (const file of filesOf(row)) fileOf.set(file, theirs);
      if (theirs === null) {
        // One whose keeping time is over names nobody: only the payments of it are still somebody's.
        if (row.clearedAt === null) doubt('documents', 'held', row.id, row.number, row.connectionId, row.entityTable, key, row.originalFormat !== null);
        doubtfulIds.push(row.id);
      }
      if (theirs !== true) continue;
      documentIds.push(row.id);
      // Its keeping time is over: the register says nothing of a person any more.
      if (row.clearedAt !== null) continue;
      const { subject: _subject, entity: _entity, claim: _claim, profileId: _profile, fileId: _file, htmlFileId: _html, xmlFileId: _xml, originalFormat, clearedAt: _clearedAt, ...kept } = row;
      if (originalFormat !== null) documents.originals = (documents.originals ?? 0) + 1;
      add(documents, row.id, plainRow({ ...kept, fields: (subject as { fields?: unknown } | null)?.fields ?? null }));
    }
  }
  // The originals still to be made of rows of theirs: kept for the law just so, with what they will say.
  if (paperTables.length > 0) for (const due of await originalDuesRepo(meta).ofTables(paperTables)) {
    const entity = readJson<{ table: string; pk: Record<string, unknown> } | null>(due.entity);
    const key = refKey(entity?.pk);
    const on = standingOf(index, due.connectionId, due.entityTable, key);
    // Whose the row was when it was issued: theirs, though it is somebody else's by now, and the other way round.
    const was = papers === undefined ? 'unknown' : await papers.owedTo(due.id);
    if (on === undefined ? was !== 'theirs' : was === 'others') continue;
    // Nothing is drawn yet that says whom it is made out to.
    if (on !== undefined && was !== 'theirs' && isShared(on, due.connectionId, due.entityTable, key)) {
      doubt('documents', 'held', due.id, due.number, due.connectionId, due.entityTable, key, true);
      on.documents.push(null);
      continue;
    }
    documents.originals = (documents.originals ?? 0) + 1;
    const { entity: _entity, ...owed } = due;
    add(documents, due.id, plainRow({ ...owed, status: 'being-made' }));
  }
  out.push(documents);

  // ── designer invoices ─────────────────────────────────────────────────────
  const invoices = source('invoices', 'held');
  if (byAddress) for await (const batch of batches((after) => {
    let query = db.selectFrom('adminium_invoice_documents').select(['id', 'kind', 'name', 'number', 'status', 'body', 'createdAt', 'updatedAt']).where('kind', '=', 'invoice').where(holdsAny(meta, 'body', [address]));
    if (after !== null) query = query.where('id', '>', after);
    return query.orderBy('id', 'asc').limit(BATCH).execute();
  })) {
    for (const row of batch) {
      const body = readJson<unknown>(row.body);
      if (!jsonHoldsAddress(body, address)) continue;
      // One that only mentions the address is made out to somebody else.
      if (documentIsTheirs({ fields: body }, person, 'none') !== true) {
        doubt('invoices', 'held', row.id, row.number);
        continue;
      }
      add(invoices, row.id, plainRow({ ...row, body }));
    }
  }
  out.push(invoices);

  // ── payments, and the payment services' own messages ──────────────────────
  const payments = source('payments', 'held');
  if (tables.length > 0 || documentIds.length > 0 || doubtfulIds.length > 0) {
    for await (const batch of batches((after) => {
      let query = db
        .selectFrom('adminium_payments')
        .select(['id', 'payableKind', 'connectionId', 'tableName', 'rowKey', 'number', 'amount', 'currency', 'refundedAmount', 'method', 'provider', 'mode', 'paidOn', 'voided', 'createdAt'])
        .where((eb) =>
          eb.or([
            ...(tables.length === 0 ? [] : [eb('tableName', 'in', tables)]),
            ...(documentIds.length + doubtfulIds.length === 0 ? [] : [eb.and([eb('payableKind', '=', 'document'), eb('rowKey', 'in', [...documentIds, ...doubtfulIds])])]),
          ]),
        );
      if (after !== null) query = query.where('id', '>', after);
      return query.orderBy('id', 'asc').limit(BATCH).execute();
    })) {
      for (const row of batch) {
        const ofDocument = row.payableKind === 'document' && documentIds.includes(row.rowKey);
        const on = standingOf(index, row.connectionId, row.tableName, row.rowKey);
        if (!ofDocument) {
          const inDoubt = row.payableKind === 'document' && doubtfulIds.includes(row.rowKey);
          if (!inDoubt && on === undefined) continue;
          // On a row somebody else is on: theirs when they are who it is asked of, or when all that was drawn of it is made out to them.
          const isTheirs = !inDoubt && on !== undefined && (!isShared(on, row.connectionId, row.tableName, row.rowKey) || on.payer === true || (on.payer === null && on.documents.length > 0 && on.documents.every((one) => one === true)));
          if (!isTheirs) {
            doubt('payments', 'held', row.id, row.number, row.connectionId, row.tableName, row.rowKey);
            continue;
          }
        }
        add(payments, row.id, plainRow({ ...row, voided: row.voided === true || row.voided === 1 }));
      }
    }
  }
  out.push(payments);

  const events = source('payment-events', 'held');
  if (byAddress) for await (const batch of batches((after) => {
    let query = db.selectFrom('adminium_payment_events').select(['id', 'provider', 'mode', 'type', 'kind', 'body', 'receivedAt']).where(holdsAny(meta, 'body', [address]));
    if (after !== null) query = query.where('id', '>', after);
    return query.orderBy('id', 'asc').limit(BATCH).execute();
  })) {
    for (const row of batch) {
      const body = readJson<unknown>(row.body);
      if (!jsonHoldsAddress(body, address)) continue;
      add(events, row.id, plainRow({ ...row, body }));
    }
  }
  out.push(events);

  // ── the rules' run history ────────────────────────────────────────────────
  const runs = source('automation-runs', 'held');
  const tableNeedles = tables.map((table) => `"${table}"`);
  if (byAddress || tableNeedles.length > 0) for await (const batch of batches((after) => {
    let query = db.selectFrom('adminium_automation_runs').select(['id', 'automationId', 'status', 'triggerEvent', 'startedAt', 'finishedAt']).where(holdsAny(meta, 'triggerEvent', [...(byAddress ? [address] : []), ...tableNeedles]));
    if (after !== null) query = query.where('id', '>', after);
    return query.orderBy('id', 'asc').limit(BATCH).execute();
  })) {
    for (const row of batch) {
      const event = readJson<{ record?: { connectionId?: unknown; table?: unknown; pk?: unknown } | null; snapshot?: unknown; event?: unknown; occurredAt?: unknown } | null>(row.triggerEvent);
      const record = event?.record ?? null;
      const key = refKey(record?.pk);
      const on = standingOf(index, record?.connectionId, record?.table, key);
      if (on === undefined && !addressOf(jsonHoldsAddress(event?.snapshot ?? null, address) || jsonHoldsAddress(event, address), record?.connectionId, record?.table, key)) continue;
      // A run holds the whole row as it stood: theirs when the row is, or when it has their address as its own and no other.
      const isTheirs = on === undefined ? isRowOf(event?.snapshot, person) : !isShared(on, record?.connectionId, record?.table, key);
      if (!isTheirs) {
        doubt('automation-runs', 'held', row.id, null, record?.connectionId, record?.table, key);
        continue;
      }
      add(runs, row.id, plainRow({ id: row.id, automationId: row.automationId, status: row.status, event: event?.event ?? null, startedAt: row.startedAt, finishedAt: row.finishedAt, snapshot: event?.snapshot ?? null }));
    }
  }
  out.push(runs);

  // ── notifications to staff ────────────────────────────────────────────────
  const notifications = source('notifications', 'held');
  if (byAddress || tableNeedles.length > 0) for await (const batch of batches((after) => {
    let query = db
      .selectFrom('adminium_notifications')
      .select(['id', 'kind', 'title', 'body', 'entity', 'createdAt', 'readAt'])
      .where((eb) => eb.or([...(byAddress ? [holdsAny(meta, 'title', [address]), holdsAny(meta, 'body', [address])] : []), ...(tableNeedles.length === 0 ? [] : [holdsAny(meta, 'entity', tableNeedles)])]));
    if (after !== null) query = query.where('id', '>', after);
    return query.orderBy('id', 'asc').limit(BATCH).execute();
  })) {
    for (const row of batch) {
      const entity = readJson<{ connectionId?: unknown; table?: unknown; pk?: unknown } | null>(row.entity);
      const key = refKey(entity?.pk);
      const on = standingOf(index, entity?.connectionId, entity?.table, key);
      if (on === undefined && !addressOf(holdsAddress(row.title, address) || holdsAddress(row.body ?? '', address), entity?.connectionId, entity?.table, key)) continue;
      const isAlone = on !== undefined && !isShared(on, entity?.connectionId, entity?.table, key);
      if (!isAlone && !namesOnly(`${row.title}\n${row.body ?? ''}`, person, on === undefined ? [] : [...on.elses], isElses(entity?.connectionId, entity?.table, key))) {
        doubt('notifications', 'held', row.id, null, entity?.connectionId, entity?.table, key);
        continue;
      }
      add(notifications, row.id, plainRow({ id: row.id, kind: row.kind, title: row.title, body: row.body, createdAt: row.createdAt, readAt: row.readAt }));
    }
  }
  out.push(notifications);

  // ── files attached to their rows ──────────────────────────────────────────
  const files = source('files', 'gave');
  // A copy row's files are theirs only as `copyFileIds` says: never another column's, nor a file the row merely names.
  const ofCopies = new Set(options.copyFiles ?? []);
  const seen = new Set<string>();
  const fileRow = (row: Record<string, unknown>) =>
    plainRow({ id: row.id, filename: row.filename, mime: row.mime, sizeBytes: row.sizeBytes, kind: row.kind, table: row.entityTable, row: row.entityId, createdAt: row.createdAt, deletedAt: row.deletedAt });
  if (tables.length > 0) {
    for await (const batch of batches((after) => {
      let query = db
        .selectFrom('adminium_files')
        .select(['id', 'filename', 'mime', 'sizeBytes', 'kind', 'entityConnectionId', 'entityTable', 'entityId', 'createdAt', 'deletedAt'])
        .where('entityTable', 'in', tables)
        .where('entityId', 'in', [...new Set(rows.map((row) => row.key))])
        .where('kind', '!=', SHIPPING_LABEL_FILE_KIND);
      if (after !== null) query = query.where('id', '>', after);
      return query.orderBy('id', 'asc').limit(BATCH).execute();
    })) {
      for (const row of batch) {
        const on = standingOf(index, row.entityConnectionId, row.entityTable, row.entityId);
        if (!ofCopies.has(row.id) && on?.whole !== true) continue;
        seen.add(row.id);
        // A document's file goes with the document; another file is theirs in a column of theirs, or on a row nobody else is on.
        const ofDocument = fileOf.get(row.id);
        const isTheirs = ofDocument !== undefined ? ofDocument : ofCopies.has(row.id) || (on !== undefined && !isShared(on, row.entityConnectionId, row.entityTable, row.entityId)) ? true : null;
        if (isTheirs === null) doubt('files', 'gave', row.id, null, row.entityConnectionId, row.entityTable, row.entityId);
        if (isTheirs !== true) continue;
        add(files, row.id, fileRow(row));
      }
    }
  }
  // A file a copy of theirs names that no row of theirs holds (an upload no record claimed yet), and that of a document of theirs whose row is not.
  const rest = [...new Set([...ofCopies, ...[...fileOf].flatMap(([id, theirs]) => (theirs === true ? [id] : []))])].filter((id) => !seen.has(id)).sort();
  for (let at = 0; at < rest.length; at += BATCH) {
    const batch = await db
      .selectFrom('adminium_files')
      .select(['id', 'filename', 'mime', 'sizeBytes', 'kind', 'entityTable', 'entityId', 'createdAt', 'deletedAt'])
      .where('id', 'in', rest.slice(at, at + BATCH))
      .orderBy('id', 'asc')
      .execute();
    for (const row of batch) if ((fileOf.get(row.id) ?? true) === true) add(files, row.id, fileRow(row));
  }
  out.push(files);

  // ── parcels booked for their orders ───────────────────────────────────────
  const labels = source('shipping-labels', 'held');
  // Their rows, and the orders that point at them by a key alone.
  const parcelRows = [...rows, ...(options.parcelRows ?? [])];
  if (parcelRows.length > 0) {
    const parcelIndex = standings(parcelRows);
    const parcelTables = [...new Set(parcelRows.flatMap((row) => [row.table, row.tableName]))];
    const rowKeys = [...new Set(parcelRows.map((row) => row.key))];
    for (let at = 0; at < rowKeys.length; at += BATCH) {
      const batch = await db
        .selectFrom('adminium_shipping_bookings')
        .select(['id', 'connectionId', 'tableName', 'rowKey', 'carrierKey', 'carrierName', 'service', 'state', 'mode', 'purpose', 'parcelNumber', 'tracking', 'labelRef', 'customsRef', 'labelGoneAt', 'createdAt'])
        .where('tableName', 'in', parcelTables)
        .where('rowKey', 'in', rowKeys.slice(at, at + BATCH))
        .orderBy('id', 'asc')
        .execute();
      for (const row of batch) {
        const on = standingOf(parcelIndex, row.connectionId, row.tableName, row.rowKey);
        if (on === undefined) continue;
        if (isShared(on, row.connectionId, row.tableName, row.rowKey)) {
          doubt('shipping-labels', 'held', row.id, row.parcelNumber, row.connectionId, row.tableName, row.rowKey);
          continue;
        }
        add(labels, row.id, plainRow({ id: row.id, carrier: row.carrierName ?? row.carrierKey, service: row.service, state: row.state, mode: row.mode, purpose: row.purpose, parcel: row.parcelNumber, tracking: row.tracking, labelHeld: row.labelRef !== null || row.customsRef !== null, labelDeletedAt: row.labelGoneAt, createdAt: row.createdAt }));
      }
    }
  }
  out.push(labels);

  return [...out, ...unsure.values()].filter((one) => one.count > 0);
}
