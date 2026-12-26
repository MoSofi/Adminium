// SPDX-License-Identifier: MIT
/**
 * WHOSE A COPY IS, WHILE SOMEBODY IS ON HOLD.
 *
 * An add-on's row is left of an order that is gone. While a hold stands, it
 * goes only when it is certainly somebody else's. So the person on hold is
 * looked for by every way the row may name them:
 *
 *  - the key of their row, where the add-on names one (`<name>_table`,
 *    `<name>_row`);
 *  - their address and their number (one they had before is known only where
 *    the audit log was allowed to keep it);
 *  - the trace of what the row was made of: whom the order named, as the
 *    removed-row history and the audit log kept it, also one link further up
 *    (a line, its order, its customer).
 *
 * Found by any of them, it is theirs and stays. It goes when it, or its trace,
 * names a known person who is not on hold, or when its address or number is
 * that of one. Anything else is in doubt (Ben ordered with his address at
 * work, and nobody can say so any more): it stays, and is counted for the
 * owner's list on Record keeping.
 */
import { auditRepo, holdsRepo, removedRowsRepo, type MetaDb } from '@adminium/meta';
import { sql, type Kysely } from 'kysely';

import type { SourceDatabase } from '../connections/manager.js';
import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import { postedColumns, type PostedPeople, type PostedTable } from '../ledgers/copies-by-receipt.js';
import type { DeclaredPeopleTable } from '../people/declared.js';

type Db = Kysely<SourceDatabase>;

/** A row an add-on's row was made of, or that is on it as well. */
export interface CopySource {
  table: string;
  key: string;
}
/** `theirs`: somebody on hold is on it; `doubt`: nobody can say that it is not theirs. Both stay. */
export type Whose = 'theirs' | 'doubt' | 'another';

export interface WhoseInput {
  meta: MetaDb;
  db: Db;
  view: SnapshotView;
  connectionId: string;
  /** Every people entry of every app on this database: a hold may be on somebody of another table. */
  everybody: readonly DeclaredPeopleTable[];
  entry: DeclaredPeopleTable;
  posted: PostedPeople;
  held: PostedTable;
  table: ResolvedTable;
  rows: readonly { row: Row; sources: readonly CopySource[] }[];
  /** Rows that go along with one that was judged: only somebody on hold on the row itself keeps them. */
  linked: boolean;
}

const said = (value: unknown): string => (value === null || value === undefined ? '' : String(value).trim().toLowerCase());

/** A number by its digits, without what a country or a trunk zero puts before them; '' for what is none. */
function digitsOf(value: unknown): string {
  const text = said(value);
  if (!/^\+?[\d\s()./-]+$/.test(text)) return '';
  const digits = text.replace(/\(0\)/g, '').replace(/\D/g, '').replace(/^0+/, '');
  return digits.length < 6 ? '' : digits;
}
/** One is the other with its country before it. */
const sameNumber = (a: string, b: string): boolean => a !== '' && b !== '' && (a.endsWith(b) || b.endsWith(a));

interface OnHold {
  /** By people table (its id), the keys of those on hold. */
  keys: ReadonlyMap<string, ReadonlySet<string>>;
  mails: ReadonlySet<string>;
  numbers: ReadonlySet<string>;
  names: ReadonlySet<string>;
}

async function peopleOnHold(input: WhoseInput): Promise<OnHold> {
  const { meta, db, view, connectionId } = input;
  const keys = new Map<string, Set<string>>();
  for (const hold of await holdsRepo(meta).active()) {
    if (hold.connectionId !== connectionId) continue;
    const id = view.linkTable(hold.personTable)?.id ?? hold.personTable;
    keys.set(id, (keys.get(id) ?? new Set()).add(hold.personKey));
  }
  const out = { keys, mails: new Set<string>(), numbers: new Set<string>(), names: new Set<string>() };
  for (const [id, theirs] of keys) {
    const table = view.linkTable(id);
    const entries = input.everybody.filter((one) => (view.linkTable(one.table)?.id ?? one.table) === id);
    if (table === null || table.primaryKey.length !== 1 || entries.length === 0) continue;
    const now = (await db.selectFrom(table.id as never).selectAll().where(db.dynamic.ref(table.primaryKey[0]!) as never, 'in', [...theirs] as never).execute()) as Row[];
    const before = (await auditRepo(meta).imagesOf(connectionId, table.id, [...theirs])).map((one) => one.image);
    for (const row of [...now, ...before]) {
      for (const entry of entries) {
        if (entry.email !== null && said(row[entry.email]) !== '') out.mails.add(said(row[entry.email]));
        if (entry.phone !== undefined && digitsOf(row[entry.phone]) !== '') out.numbers.add(digitsOf(row[entry.phone]));
        if (entry.name !== null && said(row[entry.name]) !== '') out.names.add(said(row[entry.name]));
      }
    }
  }
  return out;
}

/** Of these keys, those the column can hold: a log may have kept something else in its place, and PostgreSQL asks nothing of a number with words in it. */
function keysFor(table: ResolvedTable, keys: Iterable<string>): string[] {
  const type = table.columns.get(table.primaryKey[0]!)?.logicalType;
  return [...new Set(keys)].filter((key) => (type === 'integer' || type === 'bigint' ? /^-?\d+$/.test(key) : type === 'uuid' ? /^[\da-f-]{36}$/i.test(key) : true));
}

/** The columns of a table that link to another, each a link of one column. */
const linksTo = (view: SnapshotView, from: string, to: string): string[] =>
  view.model.relations.flatMap((one) => (one.through === null && one.from.tableId === from && one.to.tableId === to && one.from.columns.length === 1 ? [one.from.columns[0]!] : []));

/** What was kept of rows that are gone: by their key, every value one of these columns had. */
async function tracesOf(input: WhoseInput, table: ResolvedTable, keys: readonly string[], columns: readonly string[]): Promise<Map<string, Set<string>>> {
  const out = new Map<string, Set<string>>();
  const add = (key: string, value: unknown): void => {
    if (said(value) !== '') out.set(key, (out.get(key) ?? new Set()).add(String(value)));
  };
  if (keys.length === 0 || columns.length === 0) return out;
  for (const link of await removedRowsRepo(input.meta).linksOf(input.connectionId, table.id, keys)) if (columns.includes(link.via)) add(link.entityId, link.parentValue);
  const made = new Map<string, number>();
  for (const { entityId, image, made: first } of await auditRepo(input.meta).imagesOf(input.connectionId, table.id, keys)) {
    for (const column of columns) add(entityId, image[column]);
    if (first && columns.some((column) => column in image)) made.set(entityId, (made.get(entityId) ?? 0) + 1);
  }
  // SQLite gives the key of a deleted row to a later one: then nobody can say which of the two a trace is of, so it names somebody unknown too.
  for (const [key, times] of made) if (times > 1) out.set(key, (out.get(key) ?? new Set()).add(''));
  return out;
}

/** Whom these rows, which are gone, named among the people of `people`: by table and key. One with no trace is not in it. */
async function namedBy(input: WhoseInput, people: ResolvedTable, sources: readonly CopySource[]): Promise<Map<string, Set<string>>> {
  const { view, db } = input;
  const out = new Map<string, Set<string>>();
  const add = (source: string, keys: Iterable<string>): void => {
    const all = new Set([...(out.get(source) ?? []), ...keys]);
    if (all.size > 0) out.set(source, all);
  };
  for (const id of new Set(sources.map((one) => one.table))) {
    const keys = [...new Set(sources.flatMap((one) => (one.table === id ? [one.key] : [])))];
    const name = (key: string): string => `${id} ${key}`;
    // The person's own row was handed over.
    if (id === people.id) for (const key of keys) add(name(key), [key]);
    const table = view.linkTable(id);
    if (table === null || id === people.id) continue;
    const direct = linksTo(view, id, people.id);
    for (const [key, persons] of await tracesOf(input, table, keys, direct)) add(name(key), persons);
    if (direct.length > 0) continue;
    // A line: by the row it hung under, which may be there still.
    for (const above of new Set(view.model.relations.flatMap((one) => (one.from.tableId === id ? [one.to.tableId] : [])))) {
      const parent = view.linkTable(above);
      const [up, on] = [linksTo(view, id, above), linksTo(view, above, people.id)];
      if (parent === null || parent.primaryKey.length !== 1 || up.length === 0 || on.length === 0) continue;
      const traced = await tracesOf(input, table, keys, up);
      const parents = keysFor(parent, [...traced.values()].flatMap((one) => [...one]));
      if (parents.length === 0) continue;
      const persons = await tracesOf(input, parent, parents, on);
      for (const row of (await db.selectFrom(parent.id as never).selectAll().where(sql<boolean>`${sql.ref(parent.primaryKey[0]!)} in (${sql.join(parents.map((key) => sql`${key}`))})`).execute()) as Row[]) {
        const key = String(row[parent.primaryKey[0]!]);
        for (const column of on) if (said(row[column]) !== '') persons.set(key, (persons.get(key) ?? new Set()).add(String(row[column])));
      }
      for (const [key, ups] of traced) add(name(key), [...ups].flatMap((one) => [...(persons.get(one) ?? [])]));
    }
  }
  return out;
}

/** Whose each of these rows is. With nobody on hold, every one is another's. */
export async function whoseCopies(input: WhoseInput): Promise<Map<Row, Whose>> {
  const { db, view, entry, posted, held, table } = input;
  const out = new Map<Row, Whose>(input.rows.map(({ row }) => [row, 'another']));
  const onHold = input.rows.length === 0 ? null : await peopleOnHold(input);
  if (onHold === null || onHold.keys.size === 0) return out;
  const people = view.linkTable(entry.table);
  const keys = onHold.keys.get(people?.id ?? entry.table) ?? new Set<string>();
  const one = people !== null && people.primaryKey.length === 1 ? people : null;
  const listed = [...postedColumns(table, held, new Set())];
  const mailsOf = (row: Row): string[] => listed.flatMap(([name, role]) => (role === 'email' && said(row[name]) !== '' ? [said(row[name])] : []));

  const traces = input.linked || one === null || keys.size === 0 ? new Map<string, Set<string>>() : await namedBy(input, one, input.rows.flatMap(({ sources }) => sources));
  // Known people the rows may be of: by key, by address, and by the number as it is written.
  const known = new Map<string, Row>();
  if (one !== null && !input.linked && keys.size > 0) {
    const pk = one.primaryKey[0]!;
    const ask = async (column: ReturnType<typeof sql>, values: Iterable<string>): Promise<void> => {
      const all = [...new Set(values)];
      for (let from = 0; from < all.length; from += 500) {
        for (const row of (await db.selectFrom(one.id as never).selectAll().where(sql<boolean>`${column} in (${sql.join(all.slice(from, from + 500).map((value) => sql`${value}`))})`).execute()) as Row[]) known.set(String(row[pk]), row);
      }
    };
    await ask(sql.ref(pk), keysFor(one, [...traces.values()].flatMap((persons) => [...persons])));
    if (entry.email !== null) await ask(sql`lower(trim(${sql.ref(entry.email)}))`, input.rows.flatMap(({ row }) => mailsOf(row)));
    if (entry.phone !== undefined) await ask(sql.ref(entry.phone), input.rows.flatMap(({ row }) => listed.flatMap(([name]) => (digitsOf(row[name]) === '' ? [] : [String(row[name])]))));
  }
  const others = [...known].filter(([key]) => !keys.has(key)).map(([, row]) => row);

  for (const { row, sources } of input.rows) {
    const ids = held.names.flatMap((pair) => (row[pair.table] === posted.personRef && said(row[pair.row]) !== '' ? [String(row[pair.row])] : []));
    const traced = sources.map((source) => traces.get(`${source.table} ${source.key}`));
    const values = listed.map(([name]) => row[name]);
    const mails = values.map(said);
    const numbers = values.map(digitsOf);
    const theirs =
      ids.some((key) => keys.has(key)) ||
      traced.some((persons) => persons !== undefined && [...persons].some((key) => keys.has(key))) ||
      mails.some((mail) => mail !== '' && onHold.mails.has(mail)) ||
      numbers.some((number) => [...onHold.numbers].some((held) => sameNumber(held, number)));
    if (theirs) out.set(row, 'theirs');
    if (theirs || input.linked || keys.size === 0) continue;
    if (one === null) {
      out.set(row, 'doubt');
      continue;
    }
    // Every row it was made of named somebody known, and none of them is on hold.
    const clear = traced.length > 0 && traced.every((persons) => persons !== undefined && [...persons].every((key) => known.has(key)));
    const mine = mailsOf(row);
    const another =
      others.some((person) => (entry.email !== null && mine.includes(said(person[entry.email]))) || (entry.phone !== undefined && numbers.some((number) => number !== '' && number === digitsOf(person[entry.phone!])))) &&
      // Two orders are on it, and only one of them says whose it was; or it has the name of somebody on hold.
      sources.length < 2 &&
      !mails.some((name) => name !== '' && onHold.names.has(name));
    if (!clear && !(ids.length > 0 && sources.length < 2) && !another) out.set(row, 'doubt');
  }
  return out;
}
