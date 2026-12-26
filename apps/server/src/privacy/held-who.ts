// SPDX-License-Identifier: MIT
/**
 * WHICH OF THE PEOPLE A ROW OF VALUE NAMES IS THE ONE LOOKED FOR (`holders`):
 *
 *  - by their address: the entries whose address it is;
 *  - by the row itself, named with the entry that is theirs (`RowTarget.as`):
 *    somebody known by a number alone, or one of several who have an address,
 *    whom a member of staff ticked by name (`people-list.ts`).
 *
 * Entries that share one `forgotten` mark are one person: what stands beside
 * the entry found is theirs too, unless it has an address of its own that is
 * another one.
 *
 * What hangs on such a row by a declared link is theirs too: it is named here
 * as the rows are (`held-links.ts`).
 *
 * The search, the preview, the download and the erasure all ask here, so
 * nothing is erased that was not shown.
 */
import type { Holders } from '@adminium/manifest';
import { sql, type Kysely } from 'kysely';

import type { SourceDatabase } from '../connections/manager.js';
import type { ResolvedTable } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import { rowKeyOf } from '../payments/payables.js';
import { phoneDigits, samePhone } from './copy-rows.js';
import { addressIs, rowsByKey, type RowTarget } from './reading.js';
import { isAddress } from './values.js';
import type { Person } from './whose.js';

export type HolderPerson = Holders['people'][number];

/** Who is looked for: by an address, by the rows named, or both. */
export type HeldPerson = Pick<Person, 'address' | 'known'> & Partial<Pick<Person, 'except'>> & { rows?: readonly HeldTarget[] | undefined };

/**
 * A row named with its person, as it was when it was written down: `holds`,
 * the address it had for them, or, where it had none, `number` and `name`.
 * One with another by now is somebody else's; so is one that said nothing at
 * all then (all three empty) and says something now.
 */
export interface HeldTarget extends RowTarget {
  holds?: string | undefined;
  number?: string | undefined;
  name?: string | undefined;
}

interface HeldOn {
  holders: Holders;
  table: ResolvedTable;
}

/** How many rows are read at a time. */
const BATCH = 500;

const filled = (value: unknown): boolean => value !== null && value !== undefined && value !== '';

const sameWords = (a: unknown, b: string): boolean => String(a).trim().toLowerCase() === b.trim().toLowerCase();

/** The name a row gives one of its people; a number kept in the place of a name is none. */
export function nameOnRow(holder: HolderPerson, row: Row): string | null {
  const name = holder.name === undefined ? null : row[holder.name];
  return typeof name === 'string' && /\p{L}/u.test(name) ? name.trim() : null;
}

/** Whether a row says nothing of one of its people: no address, no name, no number. */
export const isBlank = (one: HolderPerson, row: Row): boolean => ![one.email, one.name, one.phone].some((column) => column !== undefined && filled(row[column]));

/** Whether a row with no address to go by says another number or another name by now. */
function saysAnother(one: HolderPerson, row: Row, { number = '', name = '' }: HeldTarget): boolean {
  const now = one.phone === undefined ? null : row[one.phone];
  const [was, is] = [phoneDigits(number), phoneDigits(now)];
  if (number !== '' && filled(now) && !(was !== null && is !== null ? samePhone(was, is) : sameWords(now, number))) return true;
  return name !== '' && one.name !== undefined && filled(row[one.name]) && !sameWords(row[one.name], name);
}

/** The entries of a row that are this person. `connectionId`: where the row is, for the rows named. */
export function whoOnRow(held: HeldOn, connectionId: string, row: Row, who: HeldPerson): HolderPerson[] {
  const { people } = held.holders;
  const key = rowKeyOf(held.table, row);
  const named = (rows: readonly HeldTarget[] | undefined, one: HolderPerson): HeldTarget | undefined => (rows ?? []).find((target) => target.connectionId === connectionId && target.table === held.table.id && target.key === key && target.as === one.forgotten);
  /** Theirs by the row, unless it has an address for them that is not the one they are known by. */
  const isNamed = (one: HolderPerson): boolean => {
    const target = named(who.rows, one);
    const holds = target?.holds ?? who.known ?? '';
    if (target === undefined) return false;
    if (target.holds === '' && target.number === '' && target.name === '') return isBlank(one, row);
    return holds === '' ? !saysAnother(one, row, target) : !filled(row[one.email]) || isAddress(row[one.email], holds);
  };
  const found = new Set(people.filter((one) => (isAddress(row[one.email], who.address) && named(who.except, one) === undefined) || isNamed(one)));
  const marks = new Set([...found].map((one) => one.forgotten));
  return people.filter((one) => found.has(one) || (marks.has(one.forgotten) && !filled(row[one.email])));
}

/** Every row of a table that names this person, each once, in the order of its key. */
export async function rowsNaming(db: Kysely<SourceDatabase>, connectionId: string, held: HeldOn, who: HeldPerson): Promise<Row[]> {
  const pk = held.table.primaryKey[0]!;
  const out = new Map<string, Row>();
  const keep = (rows: readonly Row[]): void => {
    for (const row of rows) if (whoOnRow(held, connectionId, row, who).length > 0) out.set(String(row[pk]), row);
  };
  const naming = [...new Set(held.holders.people.map((one) => one.email))].filter((column) => held.table.columns.has(column));
  if (who.address !== '' && naming.length > 0) {
    let last: Row | undefined;
    for (;;) {
      let query = db
        .selectFrom(held.table.id as never)
        .selectAll()
        .where(sql<boolean>`(${sql.join(naming.map((column) => addressIs(column, who.address)), sql` or `)})`);
      if (last !== undefined) query = query.where(sql.ref(pk), '>', last[pk] as never);
      const rows = (await query.orderBy(sql.ref(pk) as never).limit(BATCH).execute()) as Row[];
      keep(rows);
      if (rows.length < BATCH) break;
      last = rows[rows.length - 1]!;
    }
  }
  for (const key of new Set((who.rows ?? []).filter((one) => one.as !== undefined && one.connectionId === connectionId && one.table === held.table.id).map((one) => one.key))) keep(await rowsByKey(db, held.table, key));
  return [...out.values()];
}
