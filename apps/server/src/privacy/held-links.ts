// SPDX-License-Identifier: MIT
/**
 * WHAT HANGS ON A ROW OF VALUE BY A DECLARED LINK, AND SO GOES WITH ITS PERSON.
 *
 * An add-on may keep what somebody holds in parts: a member with a name, an
 * address and a mobile, and the parts of their points on rows of their own,
 * each with a link to the member (`references`), the address, and no name.
 * Two rows are one person when one links to the other (`people-list.ts`): such
 * a part is the member's, however the member was found, by an address, by a
 * number, or ticked by name. So is what hangs on the part, and what hangs on
 * a row between that names nobody (a purchase, and the parts bought in it).
 *
 * WHAT STAYS OUT, because it names somebody else as well. In doubt it does:
 *
 *  - an address, a name or a number that is not this person's, or one that
 *    nothing known of them says is theirs (a present to an address, from a
 *    member who gave none);
 *  - a second link to a row that is somebody else's (a transfer), or that
 *    leads to one;
 *  - a part of a row two people are on (a card one paid for and another was
 *    given), unless it has this person's address and the other one has not;
 *  - a link within one table (who brought a member in): it says how two of
 *    them stand to each other, never that they are one, unless the row says
 *    the same person.
 *
 * Reads only.
 */
import { sql, type Kysely } from 'kysely';

import type { SourceDatabase } from '../connections/manager.js';
import type { Row } from '../crud/mask.js';
import { rowKeyOf } from '../payments/payables.js';
import { normaliseAddress } from '../public-api/claim-code.js';
import { phoneDigits, samePhone } from './copy-rows.js';
import type { HolderTable } from './held-tables.js';
import type { TrailCandidate } from './held-trail.js';
import { isBlank, nameOnRow, rowsNaming, whoOnRow, type HeldPerson, type HeldTarget, type HolderPerson } from './held-who.js';

/** How many keys one `in` list carries. */
const CHUNK = 500;

const filled = (value: unknown): boolean => value !== null && value !== undefined && value !== '';
const words = (value: string): string => value.normalize('NFC').trim().replace(/\s+/g, ' ').toLocaleLowerCase();

/** All that is known of who somebody is, from the request and from their own rows. */
interface Known {
  addresses: Set<string>;
  names: Set<string>;
  numbers: Set<string>;
}

/** One of the add-on's tables a link may lead through. */
interface Table {
  one: TrailCandidate;
  /** With people of its own; else it only leads on. */
  held: HolderTable | undefined;
  links: { column: string; to: string }[];
}

/** A row that is theirs. */
interface Mine {
  table: Table;
  key: unknown;
  /** Who else is on it: the addresses they have there. */
  others: { address: string | null }[];
}

const addressOn = (one: HolderPerson, row: Row): string | null => (typeof row[one.email] === 'string' && row[one.email] !== '' ? normaliseAddress(row[one.email] as string) : null);
const numberOn = (one: HolderPerson, row: Row): string | null => (one.phone === undefined || !filled(row[one.phone]) ? null : String(row[one.phone]));

const sameNumber = (a: string, b: string): boolean => {
  const [one, other] = [phoneDigits(a), phoneDigits(b)];
  return one !== null && other !== null ? samePhone(one, other) : words(a) === words(b);
};

const learn = (known: Known, address: string | null | undefined, name: string | null | undefined, number: string | null | undefined): void => {
  if (typeof address === 'string' && address !== '') known.addresses.add(normaliseAddress(address));
  if (typeof name === 'string' && name.trim() !== '') known.names.add(words(name));
  if (typeof number === 'string' && number !== '') known.numbers.add(number);
};

/** Whether what a row says of one of its people is this person (`theirs`), somebody else (`other`), or nothing (`none`). */
function saidOf(one: HolderPerson, row: Row, known: Known): 'theirs' | 'other' | 'none' {
  const [address, name, number] = [addressOn(one, row), nameOnRow(one, row), numberOn(one, row)];
  if (address === null && name === null && number === null) return 'none';
  if (address !== null && !known.addresses.has(address)) return 'other';
  if (name !== null && known.names.size > 0 && !known.names.has(words(name))) return 'other';
  if (address !== null) return 'theirs';
  const hasNumber = number !== null && [...known.numbers].some((mine) => sameNumber(mine, number));
  // With no address to go by, another number is another person.
  if (number !== null && known.numbers.size > 0 && !hasNumber) return 'other';
  return hasNumber || (name !== null && known.names.has(words(name))) ? 'theirs' : 'other';
}

/** The add-on's tables with the links between them, but for its mail and what the law keeps apart. */
function tablesOfAddOn(tables: readonly HolderTable[]): Map<string, Table> {
  const out = new Map<string, Table>();
  for (const one of tables[0]?.all ?? []) {
    const held = tables.find((table) => table.ref === one.ref);
    if ((one.apart && held === undefined) || one.table.primaryKey.length !== 1) continue;
    out.set(one.ref, { one, held, links: one.columns.flatMap((column) => (typeof column.references === 'string' && one.table.columns.has(column.ref) ? [{ column: column.ref, to: column.references }] : [])) });
  }
  for (const table of out.values()) table.links = table.links.filter((link) => out.has(link.to));
  return out;
}

/** Whether a table with people of its own links to another one, straight or through a row between: else there is nothing to read. */
function anyParts(tables: ReadonlyMap<string, Table>): boolean {
  const leads = (from: Table, seen: Set<string>): boolean =>
    from.links.some(({ to }) => {
      const next = tables.get(to)!;
      if (next.held !== undefined) return true;
      return !seen.has(to) && leads(next, seen.add(to));
    });
  return [...tables.values()].some((table) => table.held !== undefined && leads(table, new Set([table.one.ref])));
}

/** What hangs on this person's rows of one add-on, each row named with its person. */
class Parts {
  readonly #known: Known = { addresses: new Set(), names: new Set(), numbers: new Set() };
  readonly #mine = new Map<string, Mine>();
  readonly #others = new Map<string, Promise<boolean>>();

  constructor(
    readonly db: Kysely<SourceDatabase>,
    readonly connectionId: string,
    readonly tables: ReadonlyMap<string, Table>,
    readonly who: HeldPerson,
  ) {}

  #at(table: Table, key: unknown): string {
    return `${table.one.ref}\u0000${String(key)}`;
  }

  #keyOf(table: Table, row: Row): unknown {
    return row[table.one.table.primaryKey[0]!];
  }

  /** Whether the request says of this row that it is somebody else's. */
  #leftAlone(table: Table, row: Row): boolean {
    const key = rowKeyOf(table.one.table, row);
    return (this.who.except ?? []).some((one) => one.connectionId === this.connectionId && one.table === table.one.table.id && one.key === key);
  }

  async found(): Promise<HeldTarget[]> {
    const { who, connectionId } = this;
    learn(this.#known, who.address, null, null);
    learn(this.#known, who.known, null, null);
    let front = new Map<string, Mine[]>();
    const add = (to: Map<string, Mine[]>, one: Mine): void => {
      this.#mine.set(this.#at(one.table, one.key), one);
      to.set(one.table.one.ref, [...(to.get(one.table.one.ref) ?? []), one]);
    };
    for (const table of this.tables.values()) {
      if (table.held === undefined) continue;
      const { people } = table.held.holders;
      for (const row of await rowsNaming(this.db, connectionId, table.held, who)) {
        const theirs = whoOnRow(table.held, connectionId, row, who);
        for (const one of theirs) learn(this.#known, addressOn(one, row), nameOnRow(one, row), numberOn(one, row));
        // Emptied already, by an erasure gone on with: who they were is on its list.
        const key = rowKeyOf(table.one.table, row);
        for (const one of who.rows ?? []) if (one.connectionId === connectionId && one.table === table.one.table.id && one.key === key) learn(this.#known, one.holds, one.name, one.number);
        const marks = new Set(theirs.map((one) => one.forgotten));
        const others = people.filter((one) => !marks.has(one.forgotten) && !isBlank(one, row)).map((one) => ({ address: addressOn(one, row) }));
        add(front, { table, key: this.#keyOf(table, row), others });
      }
    }
    const out: HeldTarget[] = [];
    while (front.size > 0) {
      const next = new Map<string, Mine[]>();
      for (const table of this.tables.values()) {
        for (const link of table.links) {
          const keys = (front.get(link.to) ?? []).map((one) => one.key);
          for (let at = 0; at < keys.length; at += CHUNK) {
            const rows = (await this.db.selectFrom(table.one.table.id as never).selectAll().where(sql.ref(link.column), 'in', keys.slice(at, at + CHUNK) as never).orderBy(sql.ref(table.one.table.primaryKey[0]!) as never).execute()) as Row[];
            for (const row of rows) {
              const key = this.#keyOf(table, row);
              if (this.#mine.has(this.#at(table, key))) continue;
              const targets = await this.#theirs(table, row, link.to);
              if (targets === null) continue;
              add(next, { table, key, others: [] });
              out.push(...targets);
            }
          }
        }
      }
      front = next;
    }
    return out;
  }

  /** A row that links to one of theirs, named with them; null when it stays out. */
  async #theirs(table: Table, row: Row, from: string): Promise<HeldTarget[] | null> {
    if (this.#leftAlone(table, row)) return null;
    const people = table.held?.holders.people ?? [];
    const said = people.map((one) => ({ one, says: saidOf(one, row, this.#known) }));
    if (said.some((each) => each.says === 'other')) return null;
    const theirs = said.filter((each) => each.says === 'theirs').map((each) => each.one);
    if (table.held !== undefined && from === table.one.ref && theirs.length === 0) return null;
    const addresses = new Set(theirs.map((one) => addressOn(one, row)).filter((address) => address !== null));
    for (const link of table.links) {
      if (!filled(row[link.column])) continue;
      const parent = this.tables.get(link.to)!;
      const mine = this.#mine.get(this.#at(parent, row[link.column]));
      if (mine === undefined ? await this.#isOther(parent, row[link.column]) : mine.others.length > 0 && (addresses.size === 0 || mine.others.some((one) => one.address !== null && addresses.has(one.address)))) return null;
    }
    // One that names nobody is theirs by the link alone.
    const marks = new Set((theirs.length > 0 ? theirs : people.slice(0, 1)).map((one) => one.forgotten));
    return [...marks].map((as): HeldTarget => {
      const same = people.filter((one) => one.forgotten === as);
      const first = (read: (one: HolderPerson, row: Row) => string | null): string => same.map((one) => read(one, row)).find((value) => value !== null) ?? '';
      return { connectionId: this.connectionId, table: table.one.table.id, key: rowKeyOf(table.one.table, row), as, holds: first(addressOn), number: first(numberOn), name: first(nameOnRow) };
    });
  }

  /** Whether a row that is not theirs is somebody else's, or leads to one that is. */
  #isOther(table: Table, key: unknown): Promise<boolean> {
    const at = this.#at(table, key);
    const known = this.#others.get(at);
    if (known !== undefined) return known;
    // Rows that link in a circle lead to nobody by it.
    this.#others.set(at, Promise.resolve(false));
    const asked = this.#readOther(table, key);
    return asked.then((other) => {
      this.#others.set(at, Promise.resolve(other));
      return other;
    });
  }

  async #readOther(table: Table, key: unknown): Promise<boolean> {
    if (table.held === undefined && table.links.length === 0) return false;
    const [row] = (await this.db.selectFrom(table.one.table.id as never).selectAll().where(sql.ref(table.one.table.primaryKey[0]!), '=', key as never).limit(1).execute()) as Row[];
    if (row === undefined) return false;
    if (this.#leftAlone(table, row) || (table.held?.holders.people ?? []).some((one) => saidOf(one, row, this.#known) === 'other')) return true;
    for (const link of table.links) {
      const next = row[link.column];
      if (!filled(next)) continue;
      const parent = this.tables.get(link.to)!;
      if (!this.#mine.has(this.#at(parent, next)) && (await this.#isOther(parent, next))) return true;
    }
    return false;
  }
}

/** The rows that hang on what this person holds on one database by a declared link, and name nobody else: each named with them. */
export async function partsOf(db: Kysely<SourceDatabase>, connectionId: string, tables: readonly HolderTable[], who: HeldPerson): Promise<HeldTarget[]> {
  const out: HeldTarget[] = [];
  for (const addOn of new Set(tables.map((one) => one.addOn))) {
    const linked = tablesOfAddOn(tables.filter((one) => one.addOn === addOn));
    if (anyParts(linked)) out.push(...(await new Parts(db, connectionId, linked, who).found()));
  }
  return out;
}

/** The person with what hangs on their rows, as everything that asks whose a row is takes them (`held-who.ts`). */
export async function withParts(db: Kysely<SourceDatabase>, connectionId: string, tables: readonly HolderTable[], who: HeldPerson): Promise<HeldPerson> {
  const parts = await partsOf(db, connectionId, tables, who);
  return parts.length === 0 ? who : { ...who, rows: [...(who.rows ?? []), ...parts] };
}
