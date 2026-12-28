// SPDX-License-Identifier: MIT
/**
 * A PERSON'S DETAILS ON THE ROWS AN ADD-ON MADE OF THEIRS.
 *
 * An app hands an order to an add-on (a posting), and the add-on's own rows
 * then hold the customer's name, address and number: the stop of a van, the
 * name of whoever took the parcel, a photo of the door. The app says only
 * that the posting carries its people (`people[].copies`: `{ "posting" }`);
 * which rows, and what of them is the person's, the add-on's manifest says
 * (`holdsPeople` on the action). A search finds those rows, a download holds
 * them and an erasure empties them, whether or not the add-on is switched on
 * or connected to the app now.
 *
 * Found by the receipts: every receipt of this posting whose source is one of
 * the person's rows, of any round, and the add-on's rows that carry one. And,
 * among the rows that carry a receipt of this posting, by what stands in them:
 * the person's address, or their row's key where the add-on names a row
 * (`<name>_table`, `<name>_row`). So a copy is found also when the order behind
 * it was deleted. From there by the add-on's own links, as the database holds
 * them, to the other tables it lists. Never a row no posting made: a stop
 * somebody typed in for a person of the same name is not theirs by that.
 *
 * SOMEBODY ELSE MAY BE ON IT. An order for Ben with Lea's address is Ben's: on
 * the add-on's row, too, only what came from her columns is hers, or holds her
 * address or key. The rest, and the rows linked to it, stay his. Where the
 * order is gone and the row names somebody whose name is not hers, nobody can
 * say any more whose the rest is: an erasure empties it, a download does not
 * hand it over (`unsure`).
 *
 * AND ANOTHER ORDER MAY BE ON IT: a stop for two orders of one door carries the
 * receipt of the first alone, and who came later is kept beside it
 * (`adminium_shared_rows`). So a row is found by the later order too, and as
 * long as another order on it is there, only what is surely the person's is
 * theirs: their name, address and number, where the other order does not say
 * the same. The door is needed for the other one, and goes with the last.
 *
 * Reads only.
 */
import { HOLDS_PEOPLE_DELETE, isPostedCopy, postedCopyTables, type HoldsPeople, type PeopleEntry, type PostedCopy } from '@adminium/manifest';
import { sql, type Kysely } from 'kysely';

import type { SourceDatabase } from '../connections/manager.js';
import type { SharedRowsRepo } from '@adminium/meta';
import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import { readInstant } from '../crud/moments.js';
import { pkLabel } from '../crud/records.js';
import { keysOf } from './shared-notes.js';
import type { ErasedRole } from '../privacy/erase-values.js';
import { foreignKeyOf } from '../public-api/tree-checks.js';

/** One of the add-on's tables that hold a person, resolved. */
export interface PostedTable {
  /** The table's id in the snapshot, and the add-on's short name for it. */
  table: string;
  ref: string;
  /** Its rows carry the receipt of the call that made them. */
  receipt: boolean;
  /** Its links to other listed tables. */
  links: { column: string; to: string }[];
  /** What of a row is the person's; `delete`: the whole row goes. */
  columns: string[] | typeof HOLDS_PEOPLE_DELETE;
  /** The pairs of columns that name a row of any table: its stored name, and its key. */
  names: { table: string; row: string }[];
}

/** One posting that carries the people of an entry, resolved. Every table is a snapshot id. */
export interface PostedPeople {
  addOn: string;
  posting: string;
  ledger: string;
  /** The app's table whose rows are posted, and how receipts name it. */
  source: string;
  sourceRef: string;
  /** How the add-on's rows name the person's own table. */
  personRef: string;
  /** The column of the posted table an input is filled from, where it is one column of the row itself. */
  map: Record<string, string>;
  /** Its rows are lines of another row (`via`): a receipt names them as its line. */
  lines: boolean;
  /** How the posted table reaches the person: null when it is their table or one of their copy tables, else its link to one. */
  up: { column: string; to: string } | null;
  receipts: string;
  tables: PostedTable[];
}

interface ManifestTable {
  ref: string;
  columns?: readonly { ref: string; type: string; references?: string }[];
  postings?: readonly { id: string; into: { addOn: string; ledger: string; action: string }; via?: string; map?: Readonly<Record<string, unknown>> }[];
}
interface AddOnDocument {
  addOn?: { ledgers?: readonly { id?: unknown; receipts?: unknown; writes?: Readonly<Record<string, { insert?: unknown }>>; actions?: Readonly<Record<string, { holdsPeople?: HoldsPeople; writes?: readonly string[] }>> }[] };
  requiredSchema?: { tables?: readonly ManifestTable[] };
}

export interface PostedResolve {
  entry: PeopleEntry;
  /** The app's tables as its manifest declares them. */
  tables: readonly ManifestTable[];
  /** The app's short names of the tables that reach the person (their own, and the entry's copy tables). */
  reaching: ReadonlySet<string>;
  /** An add-on's stored manifest on this database, or null when it is not installed there. */
  addOn: (key: string) => unknown;
  /** The real table a short name of the app (or, with `owner`, of an add-on) stands for here: its id and columns. */
  tableOf: (ref: string, owner?: string) => { id: string; columns: readonly { name: string }[] } | null;
  /** How a row of another manifest names a table (`apps/table-ref.ts`). */
  storedRef: (tableId: string) => string;
}

/** The postings that carry an entry's people, each resolved against what is here. One whose tables are gone, or whose add-on says nothing, is left out. */
export function resolvePosted(input: PostedResolve): PostedPeople[] {
  const out: PostedPeople[] = [];
  const person = input.tableOf(input.entry.table);
  for (const copy of (input.entry.copies ?? []).filter((one): one is PostedCopy => isPostedCopy(one))) {
    for (const table of postedCopyTables(copy, input.tables)) {
      const posting = table.postings!.find((one) => one.id === copy.posting)!;
      const source = input.tableOf(table.ref);
      const document = input.addOn(posting.into.addOn) as AddOnDocument | null;
      const ledger = document?.addOn?.ledgers?.find((one) => one.id === posting.into.ledger);
      const action = ledger?.actions?.[posting.into.action];
      const receipts = typeof ledger?.receipts === 'string' ? input.tableOf(ledger.receipts, posting.into.addOn) : null;
      if (source === null || receipts === null || ledger === undefined || action?.holdsPeople === undefined) continue;
      let up: PostedPeople['up'] = null;
      if (!input.reaching.has(table.ref)) {
        const link = (table.columns ?? []).find((column) => column.type === 'fk' && column.references !== undefined && input.reaching.has(column.references) && source.columns.some((one) => one.name === column.ref));
        const to = link === undefined ? null : input.tableOf(link.references!);
        if (link === undefined || to === null) continue;
        up = { column: link.ref, to: to.id };
      }
      const written = action.writes ?? Object.keys(ledger.writes ?? {});
      const listed = new Map(
        Object.entries(action.holdsPeople).flatMap(([ref, columns]) => {
          const held = input.tableOf(ref, posting.into.addOn);
          return held === null ? [] : [[ref, { held, columns }] as const];
        }),
      );
      const tables = [...listed].map(([ref, { held, columns }]): PostedTable => {
        const has = (name: string) => held.columns.some((column) => column.name === name);
        const declared = document?.requiredSchema?.tables?.find((one) => one.ref === ref)?.columns ?? [];
        return {
          table: held.id,
          ref,
          receipt: written.includes(ref) && ledger.writes?.[ref]?.insert !== undefined && has('receipt_id'),
          links: declared.flatMap((column) => (column.type === 'fk' && column.references !== undefined && column.references !== ref && listed.has(column.references) && has(column.ref) ? [{ column: column.ref, to: listed.get(column.references)!.held.id }] : [])),
          columns: columns === HOLDS_PEOPLE_DELETE ? columns : columns.filter(has),
          names: held.columns.flatMap(({ name }) => (name.endsWith('_table') && has(`${name.slice(0, -6)}_row`) ? [{ table: name, row: `${name.slice(0, -6)}_row` }] : [])),
        };
      });
      out.push({ addOn: posting.into.addOn, posting: posting.id, ledger: posting.into.ledger, source: source.id, sourceRef: input.storedRef(source.id), personRef: person === null ? '' : input.storedRef(person.id), map: Object.fromEntries(Object.entries(posting.map ?? {}).filter((one): one is [string, string] => typeof one[1] === 'string')), lines: posting.via !== undefined, up, receipts: receipts.id, tables });
    }
  }
  return out;
}

const isSet = (value: unknown): boolean => value !== null && value !== undefined && String(value).trim() !== '';

/** `column in (values)`, a chunk at a time. */
async function rowsIn(db: Kysely<SourceDatabase>, table: ResolvedTable, column: string, values: readonly unknown[], limit: number | undefined, also?: ReturnType<typeof sql<boolean>>): Promise<Row[]> {
  const out: Row[] = [];
  for (let at = 0; at < values.length && (limit === undefined || out.length < limit); at += 500) {
    let query = db
      .selectFrom(table.id as never)
      .selectAll()
      .where(sql<boolean>`${sql.ref(column)} in (${sql.join(values.slice(at, at + 500).map((value) => sql`${value as never}`))})`);
    if (also !== undefined) query = query.where(also);
    if (limit !== undefined) query = query.limit(limit - out.length);
    out.push(...((await query.execute()) as Row[]));
  }
  return out;
}

/** A value as two rows are compared by it. */
const said = (value: unknown): string => String(value).trim().toLowerCase();

/** What of a shared row is the person's: the columns of the app's row that are (null: nobody can say), what stands in them, and their address. */
export interface Part {
  columns: ReadonlySet<string> | null;
  values: ReadonlySet<string>;
  address: string;
  /** On a row another order is on as well: everything that one says. */
  others?: ReadonlySet<string>;
}

/** One of the app's rows found for the person; `theirs`: only these columns of it are, somebody else is on it too. */
export interface TheirSource {
  row: Row;
  theirs: ReadonlySet<string> | null;
}

export interface PostedRowsInput {
  db: Kysely<SourceDatabase>;
  view: SnapshotView;
  posted: PostedPeople;
  /** The person's rows of one of the app's tables, as found: their own, or the ones of a copy table. */
  theirRowsOf: (tableId: string) => readonly TheirSource[];
  /** Whether a row of one of those tables that was not found for them names somebody else. */
  othersOn: (tableId: string, row: Row) => boolean;
  tableOf: (id: string) => ResolvedTable | null;
  /** Their address ('' for none), the keys of their rows, and all that stands in those rows. */
  address: string;
  pks: readonly unknown[];
  known: ReadonlySet<string>;
  /** Of that, the name, the address and the number alone. */
  own: ReadonlySet<string>;
  /** Who else is on an add-on's row, by the note kept of it. */
  shared: { of: SharedRowsRepo['of']; where: SharedRowsRepo['where']; connectionId: string };
  /** What a row of one of the app's tables says of its person: the name, the address and the number on it. */
  detailsOf: (tableId: string, row: Row) => readonly unknown[];
  limit?: number | undefined;
}

/** An add-on's row that is the person's. */
export interface PostedRow {
  row: Row;
  /** Somebody else is on it: what of it is theirs ({@link theirsOf}). */
  part: Part | null;
  /** Nobody can say whose all of it is, for what it was made of is gone and the name on it is not theirs. */
  unsure?: true;
  /** Found by the address on it alone: nothing says it was made of a row of theirs. */
  byAddress?: true;
  /** What it was made of, by its receipt or, without one, by that of the row it links to. */
  from?: string | undefined;
}

export interface PostedRows {
  table: ResolvedTable;
  held: PostedTable;
  /** May be none: what was removed under a row of theirs is still in the removed-row history. */
  rows: PostedRow[];
}

/** What a column an add-on lists is to the person, by the kind the schema reads and its name. */
export function postedRole(table: ResolvedTable, name: string): ErasedRole {
  const column = table.table.columns.find((one) => one.name === name);
  if (column?.logicalType === 'json') return 'json';
  if (column?.semantics?.primary === 'email') return 'email';
  return name === 'name' || name.endsWith('_name') ? 'name' : 'other';
}

/** The columns of a row that are the person's though somebody else is on it too, of those its table lists. */
export function theirsOf(posted: PostedPeople, held: PostedTable, columns: readonly string[], row: Row, part: Part, pks: ReadonlySet<string>): string[] {
  const named = new Set(held.names.flatMap((pair) => (row[pair.table] === posted.personRef && pks.has(String(row[pair.row])) ? [pair.table, pair.row] : [])));
  return columns.filter((column) => {
    if (named.has(column)) return true;
    if (!isSet(row[column])) return false;
    if (part.address !== '' && said(row[column]) === part.address) return true;
    // Whose column it was filled from says it; where that cannot be told, what stands in it.
    const from = held.receipt ? posted.map[column] : undefined;
    return from !== undefined && part.columns !== null ? part.columns.has(from) : part.values.has(said(row[column]));
  });
}

/** The receipts of a posting, and their column that names the row it was for. */
function receiptsOf(posted: PostedPeople): { row: string; mine: ReturnType<typeof sql<boolean>> } {
  const [table, row] = posted.lines ? (['line_table', 'source_line'] as const) : (['source_table', 'source_row'] as const);
  const own = posted.lines ? sql<boolean>`1 = 1` : sql<boolean>`${sql.ref('line_table')} = ''`;
  return { row, mine: sql<boolean>`${sql.ref(table)} = ${posted.sourceRef} and ${sql.ref('ledger')} = ${posted.ledger} and ${sql.ref('posting')} = ${posted.posting} and ${own}` };
}

/** When each of these rows was last handed over by the posting; null: no receipt says when. */
export async function lastHandedOver(db: Kysely<SourceDatabase>, posted: PostedPeople, receipts: ResolvedTable, keys: readonly string[]): Promise<Map<string, number | null>> {
  const { row, mine } = receiptsOf(posted);
  const out = new Map<string, number | null>();
  for (const one of await rowsIn(db, receipts, row, keys, undefined, mine)) {
    const [key, at] = [String(one[row]), readInstant(one['at'])?.getTime() ?? null];
    const known = out.get(key);
    out.set(key, at === null || known === null ? null : Math.max(at, known ?? at));
  }
  return out;
}

/** What a table's rows hold of the person, by column; never a key, a secret or a link (`links`). */
export function postedColumns(table: ResolvedTable, held: PostedTable, links: ReadonlySet<string>): Map<string, ErasedRole> {
  const out = new Map<string, ErasedRole>();
  for (const name of held.columns === HOLDS_PEOPLE_DELETE ? table.columns.keys() : held.columns) {
    const column = table.columns.get(name);
    if (column !== undefined && !column.isPrimaryKey && !column.secret && !links.has(name)) out.set(name, postedRole(table, name));
  }
  return out;
}

/** The add-on's rows a posting made of the person's, table by table in the order its manifest lists them. */
export async function postedRows(input: PostedRowsInput): Promise<PostedRows[]> {
  const { db, view, posted, limit, address } = input;
  const source = input.tableOf(posted.source);
  const receipts = input.tableOf(posted.receipts);
  if (source === null || receipts === null || source.primaryKey.length !== 1 || receipts.primaryKey.length !== 1) return [];
  const key = source.primaryKey[0]!;
  const receiptKey = receipts.primaryKey[0]!;
  const pks = new Set(input.pks.map(String));
  const partOf = ({ row, theirs }: TheirSource, linked = false): Part | null =>
    theirs === null ? null : { columns: linked ? null : theirs, values: new Set([...theirs].map((column) => row[column]).filter(isSet).map(said)), address };

  // The person's rows of the posted table: found already, or by its link to one of theirs.
  const sources = new Map<string, Part | null>();
  const details = new Set<string>(input.own);
  const theirs = (row: Row, part: Part | null): void => {
    sources.set(String(row[key]), part);
    for (const value of input.detailsOf(source.id, row)) if (isSet(value) && (part === null || part.values.has(said(value)))) details.add(said(value));
  };
  const up = posted.up === null ? null : input.tableOf(posted.up.to);
  const link = posted.up === null ? null : foreignKeyOf(view, source.id, posted.up.column);
  if (posted.up !== null && (up === null || link === null || link.table.id !== up.id)) return [];
  if (posted.up === null) for (const one of input.theirRowsOf(posted.source)) theirs(one.row, partOf(one));
  else {
    const above = new Map(input.theirRowsOf(up!.id).filter((one) => isSet(one.row[link!.key])).map((one) => [String(one.row[link!.key]), one]));
    for (const row of await rowsIn(db, source, posted.up.column, [...above.values()].map((one) => one.row[link!.key]), undefined)) theirs(row, partOf(above.get(String(row[posted.up.column]))!, true));
  }

  // Every receipt of the posting that names one of them, whatever its phase and round: a row posted again keeps its first.
  const { row, mine } = receiptsOf(posted);
  const sourceOf = new Map((await rowsIn(db, receipts, row, [...sources.keys()], undefined, mine)).map((one) => [String(one[receiptKey]), { id: one[receiptKey], source: String(one[row]) }]));

  const isOn = await input.shared.where([...sources.keys()].map((id) => ({ table: source.id, key: id })));
  const made = madeOf(db, receipts, posted, source);

  const found: Found = new Map();
  for (const held of posted.tables) {
    const resolved = input.tableOf(held.table);
    if (resolved === null || resolved.primaryKey.length !== 1) continue;
    const rows = new Map<string, PostedRow>();
    found.set(held.table, { table: resolved, held, rows });
    if (!held.receipt) continue;
    const idOf = (one: Row): string => String(one[resolved.primaryKey[0]!]);
    for (const one of await rowsIn(db, resolved, 'receipt_id', [...sourceOf.values()].map((receipt) => receipt.id), limit)) rows.set(idOf(one), { row: one, part: sources.get(sourceOf.get(String(one['receipt_id']))!.source) ?? null });

    // By what stands in the rows this posting made: their address, or the key of their row.
    const listed = held.columns === HOLDS_PEOPLE_DELETE ? [...resolved.columns.keys()] : held.columns;
    const mails = address === '' ? [] : listed.filter((column) => postedRole(resolved, column) === 'email');
    const names = (one: Row, pair: PostedTable['names'][number]): boolean => one[pair.table] === posted.personRef && isSet(one[pair.row]);
    const standsIn = [
      ...mails.map((column) => sql<boolean>`lower(trim(${sql.ref(column)})) = ${address}`),
      ...(input.pks.length === 0 || posted.personRef === '' ? [] : held.names.map((pair) => sql<boolean>`(${sql.ref(pair.table)} = ${posted.personRef} and ${sql.ref(pair.row)} in (${sql.join([...pks].map((pk) => sql`${pk}`))}))`)),
    ];
    for (const one of isOn === null ? [] : await rowsNoted(db, resolved, (id) => isOn({ connectionId: input.shared.connectionId, table: resolved.id, key: id }), limit)) if (!rows.has(idOf(one))) rows.set(idOf(one), { row: one, part: null, unsure: true });
    const sharedHere = () => judgeShared({ db, posted, source, resolved, rows, sources, details, made, input });
    if (standsIn.length === 0 || (limit !== undefined && rows.size >= limit)) {
      await sharedHere();
      continue;
    }
    let query = db.selectFrom(resolved.id as never).selectAll().where(sql<boolean>`(${sql.join(standsIn, sql` or `)}) and ${sql.ref('receipt_id')} in (select ${sql.ref(receiptKey)} from ${sql.table(receipts.id)} where ${mine})`);
    if (limit !== undefined) query = query.limit(limit);
    // Judged once more here: a database may take an accent for none.
    const more = ((await query.execute()) as Row[]).filter((one) => !rows.has(idOf(one)) && (mails.some((column) => isSet(one[column]) && said(one[column]) === address) || held.names.some((pair) => names(one, pair) && pks.has(String(one[pair.row])))));
    if (more.length === 0) {
      await sharedHere();
      continue;
    }
    const orderOf = new Map((await rowsIn(db, receipts, receiptKey, more.map((one) => one['receipt_id']), undefined)).map((one) => [String(one[receiptKey]), String(one[row])]));
    const there = new Map((await rowsIn(db, source, key, [...new Set(orderOf.values())], undefined)).map((one) => [String(one[key]), one]));
    const parents = up === null ? null : new Map((await rowsIn(db, up, link!.key, [...there.values()].map((one) => one[posted.up!.column]).filter(isSet), undefined)).map((one) => [String(one[link!.key]), one]));
    for (const one of more) {
      const of = there.get(orderOf.get(String(one['receipt_id'])) ?? '');
      const above = of === undefined || parents === null ? of : parents.get(String(of[posted.up!.column]));
      const others = held.names.some((pair) => names(one, pair) && !pks.has(String(one[pair.row]))) || (above !== undefined && input.othersOn(up === null ? source.id : up.id, above));
      const strange = of === undefined && listed.some((column) => postedRole(resolved, column) === 'name' && isSet(one[column]) && !input.known.has(said(one[column])));
      const named = held.names.some((pair) => names(one, pair) && pks.has(String(one[pair.row])));
      rows.set(idOf(one), { row: one, ...(named ? {} : { byAddress: true as const }), part: others ? { columns: null, values: new Set(), address } : null, ...(strange ? { unsure: true as const } : {}) });
    }
    await sharedHere();
  }
  // One made of a row of somebody else that is still there stays that row's, whatever it links to.
  await followLinks(db, view, found, limit, { made, takes: (own) => !own.there });
  return [...found.values()].map((one) => ({ table: one.table, held: one.held, rows: [...one.rows.values()] }));
}

/** The rows of a table a note names, found by reading its keys: the note itself keeps only their hash. */
async function rowsNoted(db: Kysely<SourceDatabase>, table: ResolvedTable, noted: (key: string) => boolean, limit: number | undefined): Promise<Row[]> {
  const keys: unknown[] = [];
  for await (const page of keysOf(db, table)) keys.push(...page.filter((one) => noted(String(one))));
  return await rowsIn(db, table, table.primaryKey[0]!, keys, limit);
}

/** Of the rows found, those another order is on as well, by the notes: while that one is there, only what is surely the person's is theirs. */
async function judgeShared(at: { db: Kysely<SourceDatabase>; posted: PostedPeople; source: ResolvedTable; resolved: ResolvedTable; rows: Map<string, PostedRow>; sources: ReadonlyMap<string, Part | null>; details: ReadonlySet<string>; made: MadeOfRows; input: PostedRowsInput }): Promise<void> {
  const { db, posted, source, resolved, rows, input } = at;
  const notes = await input.shared.of(input.shared.connectionId, resolved.id, [...rows.values()].map((one) => pkLabel(resolved, one.row)));
  if (notes.size === 0) return;
  const noted = [...rows.values()].filter((one) => notes.has(pkLabel(resolved, one.row)));
  const made = await at.made(noted.map((one) => one.row));
  const mine = `${posted.sourceRef} `;
  /** The orders on a row that are not the person's: by their table and key; one of another app's table is only known to be there. */
  const strangers = (one: PostedRow): { table: string; key: string }[] => {
    const by = made.get(one.row);
    const maker = by === undefined ? [] : by.id.startsWith(mine) ? [{ table: source.id, key: by.id.slice(mine.length) }] : [{ table: '', key: by.id }];
    return [...maker, ...notes.get(pkLabel(resolved, one.row))!].filter((other) => other.table !== source.id || !at.sources.has(other.key));
  };
  const there = new Map<string, Row | null>();
  const asked = noted.flatMap(strangers);
  for (const id of new Set(asked.map((one) => one.table))) {
    const keys = [...new Set(asked.flatMap((one) => (one.table === id ? [one.key] : [])))];
    const table = id === '' ? null : input.tableOf(id);
    // One that cannot be read counts as there, with nothing known of it.
    if (table === null || table.primaryKey.length !== 1) for (const key of keys) there.set(`${id} ${key}`, null);
    else for (const row of await rowsIn(db, table, table.primaryKey[0]!, keys, undefined)) there.set(`${id} ${String(row[table.primaryKey[0]!])}`, row);
  }
  for (const one of noted) {
    const others = strangers(one);
    // Its own receipt is gone: nobody can say who made it.
    const unknown = made.get(one.row) === undefined;
    const living = others.map((other) => `${other.table} ${other.key}`).filter((id) => there.has(id));
    if (living.length > 0) {
      const theirs = new Set(living.flatMap((id) => Object.values(there.get(id) ?? {})).filter(isSet).map(said));
      one.part = { columns: null, values: new Set([...at.details].filter((value) => !theirs.has(value))), address: theirs.has(input.address) ? '' : input.address, others: theirs };
      delete one.unsure;
    } else if (others.length === 0 && !unknown) delete one.unsure;
    else if (one.part === null) one.unsure = true;
  }
}

type Found = Map<string, { table: ResolvedTable; held: PostedTable; rows: Map<string, PostedRow> }>;

/** What a row was made of, by its receipt, and whether that is there still. */
interface MadeOf {
  id: string;
  there: boolean;
}
type MadeOfRows = (rows: readonly Row[]) => Promise<Map<Row, MadeOf>>;

/** Reads what rows were made of; one without a receipt is not in the answer. A source of another table is taken for there: what the posting carries says nothing of it. */
function madeOf(db: Kysely<SourceDatabase>, receipts: ResolvedTable, posted: PostedPeople, source: ResolvedTable): MadeOfRows {
  const known = new Map<string, MadeOf>();
  const key = receipts.primaryKey[0]!;
  return async (rows) => {
    const ask = [...new Set(rows.map((row) => row['receipt_id']).filter((id) => isSet(id) && !known.has(String(id))))];
    const mine = new Map<string, string>();
    for (const one of await rowsIn(db, receipts, key, ask, undefined)) {
      const [table, row] = posted.lines && isSet(one['line_table']) ? [one['line_table'], one['source_line']] : [one['source_table'], one['source_row']];
      known.set(String(one[key]), { id: `${String(table)} ${String(row)}`, there: true });
      if (table === posted.sourceRef) mine.set(String(one[key]), String(row));
    }
    const there = new Set((await rowsIn(db, source, source.primaryKey[0]!, [...new Set(mine.values())], undefined)).map((one) => String(one[source.primaryKey[0]!])));
    for (const [id, row] of mine) if (!there.has(row)) known.set(id, { ...known.get(id)!, there: false });
    return new Map(rows.flatMap((row) => (known.has(String(row['receipt_id'])) ? [[row, known.get(String(row['receipt_id']))!] as const] : [])));
  };
}

interface Follow {
  made: MadeOfRows;
  /** Of a linked row made of another source than the row it links to: whether it goes along. */
  takes: (own: MadeOf) => boolean;
  /** Of the rows that would go along, those that may. */
  mayGo?: ((table: PostedTable, rows: readonly Row[]) => Promise<ReadonlySet<Row>>) | undefined;
}

/** Adds what is linked to the rows found, and to these in turn, until nothing new is found: each as much the person's as the row it links to. */
async function followLinks(db: Kysely<SourceDatabase>, view: SnapshotView, found: Found, limit: number | undefined, follow: Follow): Promise<void> {
  const asked = new Set<string>();
  const first = [...found.values()].flatMap((one) => [...one.rows.values()]);
  const from = await follow.made(first.map((one) => one.row));
  for (const one of first) one.from = from.get(one.row)?.id;
  for (let grew = true; grew; ) {
    grew = false;
    for (const one of found.values()) {
      for (const link of one.held.links) {
        const to = found.get(link.to);
        const points = foreignKeyOf(view, one.table.id, link.column);
        if (to === undefined || points === null || points.table.id !== to.table.id) continue;
        const fresh = [...to.rows].filter(([id]) => !asked.has(`${one.table.id} ${link.column} ${id}`));
        if (fresh.length === 0) continue;
        for (const [id] of fresh) asked.add(`${one.table.id} ${link.column} ${id}`);
        const parents = new Map(fresh.map(([, parent]) => [String(parent.row[points.key]), parent]));
        const linked = (await rowsIn(db, one.table, link.column, fresh.map(([, value]) => value.row[points.key]), limit)).filter((row) => !one.rows.has(String(row[one.table.primaryKey[0]!])));
        const own = await follow.made(linked);
        const along = linked.filter((row) => {
          const made = own.get(row);
          return made === undefined || made.id === parents.get(String(row[link.column]))!.from || follow.takes(made);
        });
        const may = follow.mayGo === undefined ? null : await follow.mayGo(one.held, along);
        for (const row of along) {
          const id = String(row[one.table.primaryKey[0]!]);
          if (one.rows.has(id) || (limit !== undefined && one.rows.size >= limit) || may?.has(row) === false) continue;
          const { part, unsure, byAddress, from: above } = parents.get(String(row[link.column]))!;
          one.rows.set(id, { row, part, ...(unsure === true ? { unsure } : {}), ...(byAddress === true ? { byAddress } : {}), from: own.get(row)?.id ?? above });
          grew = true;
        }
      }
    }
  }
}

export interface LeftBehindInput {
  db: Kysely<SourceDatabase>;
  view: SnapshotView;
  posted: PostedPeople;
  /** The table looked through: one the posting adds rows to. */
  held: PostedTable;
  tableOf: (id: string) => ResolvedTable | null;
  /** The day before which the last receipt of a row's source was written. */
  before: string;
  after: unknown;
  limit: number;
  /** Of rows whose source (its key, by row) is gone, those that may go. */
  mayGo: (rows: ReadonlyMap<Row, string>) => Promise<ReadonlySet<Row>>;
  /** Of the rows linked to those, the ones that may go along. */
  mayGoAlong: (table: PostedTable, rows: readonly Row[]) => Promise<ReadonlySet<Row>>;
}

/**
 * The rows a posting made of a row that is not there any more, and what is
 * linked to them: a part of the table at a time, from behind the key `after`.
 * `next` is where the next part starts; undefined: there is none.
 */
export async function leftBehind(input: LeftBehindInput): Promise<{ rows: PostedRows[]; next: unknown }> {
  const { db, view, posted, held, before, limit } = input;
  const source = input.tableOf(posted.source);
  const receipts = input.tableOf(posted.receipts);
  const table = input.tableOf(held.table);
  if (table === null || source === null || receipts === null || [table, source, receipts].some((one) => one.primaryKey.length !== 1)) return { rows: [], next: undefined };
  const [pk, key, receiptKey] = [table.primaryKey[0]!, source.primaryKey[0]!, receipts.primaryKey[0]!];
  const { row, mine } = receiptsOf(posted);
  // One emptied before is finished: it is not read again.
  const nullable = held.columns === HOLDS_PEOPLE_DELETE ? [] : held.columns.filter((name) => table.columns.get(name)?.nullable === true);
  let query = db.selectFrom(table.id as never).selectAll().where(sql<boolean>`${sql.ref('receipt_id')} in (select ${sql.ref(receiptKey)} from ${sql.table(receipts.id)} where ${mine} and ${sql.ref('at')} < ${before})`);
  if (nullable.length > 0) query = query.where(sql<boolean>`(${sql.join(nullable.map((name) => sql<boolean>`${sql.ref(name)} is not null`), sql` or `)})`);
  if (input.after !== undefined) query = query.where(sql<boolean>`${sql.ref(pk)} > ${input.after as never}`);
  const page = (await query.orderBy(sql.ref(pk)).limit(limit).execute()) as Row[];
  const next = page.length < limit ? undefined : page.at(-1)![pk];
  if (page.length === 0) return { rows: [], next };
  const sourceOf = new Map((await rowsIn(db, receipts, receiptKey, [...new Set(page.map((one) => one['receipt_id']))], undefined)).map((one) => [String(one[receiptKey]), String(one[row])]));
  const sources = [...new Set(sourceOf.values())];
  const stays = new Set((await rowsIn(db, source, key, sources, undefined)).map((one) => String(one[key])));
  // Handed over again since: its time has not come.
  for (const one of await rowsIn(db, receipts, row, sources, undefined, sql<boolean>`${mine} and ${sql.ref('at')} >= ${before}`)) stays.add(String(one[row]));
  const gone = page.filter((one) => !stays.has(sourceOf.get(String(one['receipt_id'])) ?? ''));
  const going = gone.length === 0 ? new Set<Row>() : await input.mayGo(new Map(gone.map((one) => [one, sourceOf.get(String(one['receipt_id'])) ?? ''])));
  if (going.size === 0) return { rows: [], next };
  const found: Found = new Map();
  for (const one of posted.tables) {
    const resolved = input.tableOf(one.table);
    if (resolved === null || resolved.primaryKey.length !== 1) continue;
    found.set(one.table, { table: resolved, held: one, rows: new Map(one.table === held.table ? [...going].map((row) => [String(row[pk]), { row, part: null }]) : []) });
  }
  // A linked row of another source has a turn of its own, by the time and the holds of that one.
  await followLinks(db, view, found, undefined, { made: madeOf(db, receipts, posted, source), takes: () => false, mayGo: input.mayGoAlong });
  return { rows: [...found.values()].map((one) => ({ table: one.table, held: one.held, rows: [...one.rows.values()] })), next };
}
