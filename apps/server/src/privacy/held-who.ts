// SPDX-License-Identifier: MIT
/**
 * WHICH OF THE PEOPLE A ROW OF VALUE NAMES IS THE ONE LOOKED FOR (`holders`):
 * by their address, or, for somebody known by a number alone, by that.
 *
 *  - By the address: the entries whose address it is.
 *  - By the number, read as everywhere else (`parsePhone`, exact): the entries
 *    that hold it, on a row that names no address for them. A row with an
 *    address belongs to whoever has the address; the number may be one a
 *    family shares, so there only the number itself is theirs.
 *  - Entries that share one `forgotten` mark are one person: what stands
 *    beside the entry found is theirs too, unless it has an address of its
 *    own that is another one.
 *
 * The search, the preview, the download and the erasure all ask here, so
 * nothing is erased that was not shown.
 */
import type { Holders } from '@adminium/manifest';
import { sql, type Kysely } from 'kysely';

import type { SourceDatabase } from '../connections/manager.js';
import type { ResolvedTable } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import { parsePhone } from '../phone/index.js';
import { findRowsByPhone } from '../sms/consent/find-rows.js';
import { addressIs } from './reading.js';
import { isAddress } from './values.js';

export type HolderPerson = Holders['people'][number];

/** Who is looked for: by an address, or (with an empty one) by a number. */
export interface HeldPerson {
  address: string;
  phone?: { e164: string; country: string | null } | undefined;
}

interface HeldOn {
  holders: Holders;
  table: ResolvedTable;
}

/** How many rows are read at a time. */
const BATCH = 500;

const filled = (value: unknown): boolean => value !== null && value !== undefined && value !== '';

/** The entries of a row that are this person, and those that hold only their number. */
export function whoOnRow(people: readonly HolderPerson[], row: Row, who: HeldPerson): { theirs: HolderPerson[]; numberOnly: HolderPerson[] } {
  const holdsNumber = (one: HolderPerson): boolean => {
    if (who.phone === undefined || one.phone === undefined) return false;
    const read = parsePhone(row[one.phone], who.phone.country);
    return read.ok && read.e164 === who.phone.e164;
  };
  const addressed = (one: HolderPerson): boolean => people.some((other) => other.forgotten === one.forgotten && filled(row[other.email]));
  const byNumber = people.filter(holdsNumber);
  const found = new Set([...people.filter((one) => isAddress(row[one.email], who.address)), ...byNumber.filter((one) => !addressed(one))]);
  const marks = new Set([...found].map((one) => one.forgotten));
  const theirs = people.filter((one) => found.has(one) || (marks.has(one.forgotten) && !filled(row[one.email])));
  return { theirs, numberOnly: byNumber.filter((one) => !theirs.includes(one)) };
}

/** Every row of a table that names this person, each once, in the order of its key. */
export async function rowsNaming(db: Kysely<SourceDatabase>, held: HeldOn, who: HeldPerson): Promise<Row[]> {
  const { people } = held.holders;
  const pk = held.table.primaryKey[0]!;
  const out = new Map<string, Row>();
  const keep = (rows: readonly Row[]): void => {
    for (const row of rows) {
      const { theirs, numberOnly } = whoOnRow(people, row, who);
      if (theirs.length + numberOnly.length > 0) out.set(String(row[pk]), row);
    }
  };
  const naming = [...new Set(people.map((one) => one.email))].filter((column) => held.table.columns.has(column));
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
  if (who.phone !== undefined) {
    const keys = new Set<unknown>();
    for (const column of new Set(people.flatMap((one) => (one.phone === undefined || !held.table.columns.has(one.phone) ? [] : [one.phone])))) {
      for (const found of await findRowsByPhone({ db, table: held.table, column, ...who.phone })) keys.add(found[pk]);
    }
    const wanted = [...keys];
    for (let at = 0; at < wanted.length; at += BATCH) {
      keep((await db.selectFrom(held.table.id as never).selectAll().where(sql.ref(pk), 'in', wanted.slice(at, at + BATCH) as never).orderBy(sql.ref(pk) as never).execute()) as Row[]);
    }
  }
  return [...out.values()];
}
