// SPDX-License-Identifier: MIT
/**
 * THE FILES A DATABASE NAMES, read out of every column that could hold a name.
 *
 * Whichever way a value names one of Adminium's files (its id, its address, its
 * key in a store, alone or inside a list, a page or a letter), the file's id is
 * written in it (`files/refs.ts`, `files/drivers/keys.ts`). So nothing here
 * asks what a column is for: it reads every one that is no number, date or
 * bytes, and takes the ids it finds. A place added later is read without
 * anybody thinking of it.
 *
 * Read in parts: a table with a plain key goes by it, {@link PART} rows a
 * statement, and only a value that holds an id comes back at all. A table with
 * no such key is asked in one statement, and one that answers with more than
 * {@link MOST} rows counts as not read.
 */
import type { Dialect } from '@adminium/engine';
import { sql, type Kysely, type RawBuilder, type TableMetadata } from 'kysely';

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the owner's databases and the store of our own are read alike.
type AnyDb = Kysely<any>;

/** Rows one statement goes through. */
const PART = 2_000;
/** Rows a table with no plain key may answer with. */
const MOST = 20_000;

const FILE_ID = /file_[0-9A-HJKMNP-TV-Z]{26}/g;

/** Types whose value can hold no name. Anything else is read, one never heard of too. */
const NO_TEXT = /^_?(?:(?:tiny|small|medium|big)?int(?:eger)?|int[248]|(?:small|big)?serial|float[48]?|double(?: precision)?|real|numeric|decimal|money|bool(?:ean)?|date|time(?:tz)?|timestamp(?:tz)?|datetime|year|interval|uuid|bytea|(?:tiny|medium|long)?blob|(?:var)?binary|bit|varbit|point|line|lseg|box|path|polygon|circle|geometry|geography|inet|cidr|macaddr8?|tsvector|vector)$/i;
/** A key whose order is the order it is asked in, and that comes back as it went. */
const PLAIN_KEY = /^(?:(?:tiny|small|medium|big)?int(?:eger)?|int[248]|(?:small|big)?serial|uuid|(?:var)?char|character(?: varying)?|bpchar|text)$/i;

/** Every file id written in a value. */
export function fileIdsWritten(text: string): string[] {
  return text.match(FILE_ID) ?? [];
}

const typeOf = (name: string): string => name.replace(/\(.*$/, '').replace(/ unsigned.*$/i, '').trim();

/** The ids one table names, part by part. Throws when it cannot be read. */
export async function* fileIdsOfTable(db: AnyDb, dialect: Dialect, table: TableMetadata, key: readonly string[]): AsyncGenerator<string[]> {
  // SQLite keeps text in a column of any type.
  const columns = table.columns.filter((column) => dialect === 'sqlite' || !NO_TEXT.test(typeOf(column.dataType))).map((column) => column.name);
  if (columns.length === 0) return;
  const from = table.schema === undefined || dialect === 'sqlite' ? sql.id(table.name) : sql.id(table.schema, table.name);
  const asText = (column: string) => (dialect === 'mysql' ? sql<string>`cast(${sql.id(column)} as char)` : sql<string>`cast(${sql.id(column)} as text)`);
  const holds = (column: string) => sql<boolean>`${asText(column)} like ${'%file_%'}`;
  const named = sql.join(columns.map((column, at) => sql`case when ${holds(column)} then ${asText(column)} end as ${sql.id(`c${String(at)}`)}`));
  const anyHolds = sql.join(columns.map(holds), sql` or `);
  const idsOf = (rows: readonly Record<string, unknown>[]): string[] =>
    rows.flatMap((row) => columns.flatMap((_, at) => {
      const value = row[`c${String(at)}`];
      return typeof value === 'string' ? fileIdsWritten(value) : Buffer.isBuffer(value) ? fileIdsWritten(value.toString('utf8')) : [];
    }));

  async function* atOnce(which: RawBuilder<unknown>): AsyncGenerator<string[]> {
    const { rows } = await sql<Record<string, unknown>>`select ${named} from ${from} where ${which} limit ${sql.lit(MOST + 1)}`.execute(db);
    if (rows.length > MOST) throw new Error('This table has no key to be read by, and names too many files for one answer.');
    yield idsOf(rows);
  }

  const byKey = key.length === 1 ? table.columns.find((column) => column.name === key[0]) : undefined;
  if (byKey !== undefined && PLAIN_KEY.test(typeOf(byKey.dataType))) {
    const at = sql.id(byKey.name);
    // The key is the one the table had when it was last looked at, so two rows may share it by now: each part
    // begins with the key the last one ended on, and one that ends where another did gets no further.
    const ends = new Set<unknown>();
    for (let after: unknown; ; ) {
      const { rows } = await sql<Record<string, unknown>>`select ${at} as k, ${named} from ${from} ${after === undefined ? sql`` : sql`where ${at} >= ${after}`} order by ${at} limit ${sql.lit(PART)}`.execute(db);
      yield idsOf(rows);
      if (rows.length < PART) {
        // Rows with no key come last for some, and are no `>=` of anything.
        if (after !== undefined) yield* atOnce(sql`${at} is null and (${anyHolds})`);
        return;
      }
      const last = rows.at(-1)!['k'];
      if (last === null || last === undefined || (typeof last === 'number' && !Number.isSafeInteger(last)) || ends.has(last)) break;
      ends.add(last);
      after = last;
    }
  }
  yield* atOnce(anyHolds);
}
