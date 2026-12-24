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
 * Found by the receipts alone: every receipt of this posting whose source is
 * one of the person's rows, of any round, and the add-on's rows that carry
 * one. From there by the add-on's own links, as the database holds them, to
 * the other tables it lists. Never by a name or an address: a stop somebody
 * typed in for a person of the same name is not theirs by that.
 *
 * Reads only.
 */
import { HOLDS_PEOPLE_DELETE, isPostedCopy, postedCopyTables, type HoldsPeople, type PeopleEntry, type PostedCopy } from '@adminium/manifest';
import { sql, type Kysely } from 'kysely';

import type { SourceDatabase } from '../connections/manager.js';
import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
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
}

/** One posting that carries the people of an entry, resolved. Every table is a snapshot id. */
export interface PostedPeople {
  addOn: string;
  posting: string;
  ledger: string;
  /** The app's table whose rows are posted, and how receipts name it. */
  source: string;
  sourceRef: string;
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
  postings?: readonly { id: string; into: { addOn: string; ledger: string; action: string }; via?: string }[];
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
        };
      });
      out.push({ addOn: posting.into.addOn, posting: posting.id, ledger: posting.into.ledger, source: source.id, sourceRef: input.storedRef(source.id), lines: posting.via !== undefined, up, receipts: receipts.id, tables });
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

export interface PostedRowsInput {
  db: Kysely<SourceDatabase>;
  view: SnapshotView;
  posted: PostedPeople;
  /** The person's rows of one of the app's tables, as found: their own, or the ones of a copy table. */
  theirRowsOf: (tableId: string) => readonly Row[];
  tableOf: (id: string) => ResolvedTable | null;
  limit?: number | undefined;
}

export interface PostedRows {
  table: ResolvedTable;
  held: PostedTable;
  /** May be none: what was removed under a row of theirs is still in the removed-row history. */
  rows: Row[];
}

/** The add-on's rows a posting made of the person's, table by table in the order its manifest lists them. */
export async function postedRows(input: PostedRowsInput): Promise<PostedRows[]> {
  const { db, view, posted, limit } = input;
  const source = input.tableOf(posted.source);
  const receipts = input.tableOf(posted.receipts);
  if (source === null || receipts === null || source.primaryKey.length !== 1 || receipts.primaryKey.length !== 1) return [];
  const key = source.primaryKey[0]!;

  // The person's rows of the posted table: found already, or by its link to one of theirs.
  let sources: readonly Row[];
  if (posted.up === null) sources = input.theirRowsOf(posted.source);
  else {
    const to = input.tableOf(posted.up.to);
    const link = foreignKeyOf(view, source.id, posted.up.column);
    if (to === null || link === null || link.table.id !== to.id) return [];
    sources = await rowsIn(db, source, posted.up.column, input.theirRowsOf(to.id).map((row) => row[link.key]).filter(isSet), undefined);
  }
  const keys = [...new Set(sources.map((row) => row[key]).filter(isSet).map(String))];
  if (keys.length === 0) return [];

  // Every receipt of the posting that names one of them, whatever its phase and round: a row posted again keeps its first.
  const [table, row] = posted.lines ? ['line_table', 'source_line'] : ['source_table', 'source_row'];
  const own = posted.lines ? sql<boolean>`1 = 1` : sql<boolean>`${sql.ref('line_table')} = ''`;
  const mine = sql<boolean>`${sql.ref(table!)} = ${posted.sourceRef} and ${sql.ref('ledger')} = ${posted.ledger} and ${sql.ref('posting')} = ${posted.posting} and ${own}`;
  const ids = (await rowsIn(db, receipts, row!, keys, undefined, mine)).map((one) => one[receipts.primaryKey[0]!]);
  if (ids.length === 0) return [];

  const found = new Map<string, { table: ResolvedTable; held: PostedTable; rows: Map<string, Row> }>();
  for (const held of posted.tables) {
    const resolved = input.tableOf(held.table);
    if (resolved === null || resolved.primaryKey.length !== 1) continue;
    const rows = held.receipt ? await rowsIn(db, resolved, 'receipt_id', ids, limit) : [];
    found.set(held.table, { table: resolved, held, rows: new Map(rows.map((one) => [String(one[resolved.primaryKey[0]!]), one])) });
  }
  // Then what is linked to those, and to these in turn, until nothing new is found.
  const asked = new Set<string>();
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
        for (const linked of await rowsIn(db, one.table, link.column, fresh.map(([, value]) => value[points.key]), limit)) {
          const id = String(linked[one.table.primaryKey[0]!]);
          if (one.rows.has(id) || (limit !== undefined && one.rows.size >= limit)) continue;
          one.rows.set(id, linked);
          grew = true;
        }
      }
    }
  }
  return [...found.values()].map((one) => ({ table: one.table, held: one.held, rows: [...one.rows.values()] }));
}
