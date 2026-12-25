// SPDX-License-Identifier: MIT
/**
 * THE ROWS THAT HOLD A PHONE NUMBER, however it was typed (`people-list.ts`).
 *
 *  - CERTAIN: the stored number reads as exactly this one (`parsePhone`).
 *  - MAYBE: the country of one of the two is not known (a number written as at
 *    home, while the server knows no country), so only the digits after the
 *    country's part are compared. Two countries may give out the same digits:
 *    such a row is shown, and never taken by itself.
 *
 * SQL cannot compare numbers as people write them, so every filled value is
 * read, a batch at a time by the primary key.
 */
import { sql, type Kysely, type SqlBool } from 'kysely';

import type { SourceDatabase } from '../connections/manager.js';
import type { ResolvedTable } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import { rowKeyOf } from '../payments/payables.js';
import { parsePhone } from '../phone/index.js';
import { pastKey } from '../sms/consent/find-rows.js';
import { rowsByKey } from './reading.js';

const BATCH = 500;
/** The fewest digits after the country's part that are still a number to look for. */
const DIGITS_MIN = 6;
/** The most digits a country's part and the 0 after it may add in front. */
const MOST_IN_FRONT = 4;

/** A number looked for. */
export interface SearchedNumber {
  /** The exact number; null while its country is not known. */
  e164: string | null;
  /** The country local spellings are read in here; null when none is set. */
  country: string | null;
  callingCode: string | null;
  /** Its digits after the country's part, without a leading 0. */
  digits: string;
}

const bare = (value: string): string => value.replace(/\(\s*0\s*\)/g, '').replace(/\D+/g, '').replace(/^0+/, '');

/** The number typed; null when it is none. */
export function searchedNumber(raw: string, country: string | null): SearchedNumber | null {
  const read = parsePhone(raw, country);
  if (read.ok) return { e164: read.e164, country, callingCode: read.callingCode, digits: read.nationalDigits.replace(/^0+/, '') };
  // Written as at home, and nobody said where home is; or a "+43 (0)…" that reads as no number at all.
  const digits = /^[\d\s()+/.-]+$/.test(raw) ? bare(raw) : '';
  return digits.length >= DIGITS_MIN && digits.length <= 15 ? { e164: null, country, callingCode: null, digits } : null;
}

/** Whether a stored value is this number, or may be. */
export function holdsNumber(value: unknown, number: SearchedNumber): 'certain' | 'maybe' | null {
  if ((typeof value !== 'string' && typeof value !== 'number') || value === '') return null;
  const written = String(value);
  const read = parsePhone(written, number.country);
  if (read.ok && number.e164 !== null) return read.e164 === number.e164 ? 'certain' : null;
  const digits = bare(written);
  if (digits === number.digits) return 'maybe';
  if (!digits.endsWith(number.digits)) return null;
  const front = digits.slice(0, digits.length - number.digits.length).replace(/0$/, '');
  return number.callingCode === null ? (front.length <= MOST_IN_FRONT ? 'maybe' : null) : front === number.callingCode ? 'maybe' : null;
}

/** The rows holding this number in one of `columns`, in the order of their keys. */
export async function rowsWithNumber(db: Kysely<SourceDatabase>, table: ResolvedTable, columns: readonly string[], number: SearchedNumber): Promise<{ row: Row; certain: boolean }[]> {
  const { primaryKey } = table;
  const held = columns.filter((column) => table.columns.has(column));
  if (primaryKey.length === 0 || held.length === 0) return [];
  const found = new Map<string, boolean>();
  let last: Row | undefined;
  for (;;) {
    let select = db
      .selectFrom(table.id as never)
      .select([...new Set([...primaryKey, ...held])] as never)
      .where(sql<SqlBool>`(${sql.join(held.map((column) => sql<SqlBool>`${sql.ref(column)} is not null`), sql` or `)})`);
    if (last !== undefined) select = select.where(pastKey(primaryKey, last));
    for (const key of primaryKey) select = select.orderBy(key as never, 'asc');
    const rows = (await select.limit(BATCH).execute()) as Row[];
    for (const row of rows) {
      const hits = held.map((column) => holdsNumber(row[column], number));
      if (hits.some((hit) => hit !== null)) found.set(rowKeyOf(table, row), hits.includes('certain'));
    }
    if (rows.length < BATCH) break;
    last = rows.at(-1);
  }
  const out: { row: Row; certain: boolean }[] = [];
  for (const [key, certain] of found) for (const row of await rowsByKey(db, table, key)) out.push({ row, certain });
  return out;
}
