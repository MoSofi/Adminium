// SPDX-License-Identifier: MIT
/**
 * WHOM AN ADDRESS OR A NUMBER MAY MEAN: a list of people, each with their
 * name, their app and what hangs on them. A member of staff ticks who is
 * meant; a download and an erasure take the ticked ones alone. There is one
 * list whatever was typed, and nobody on it is taken by itself unless they
 * are the only one, and certain ({@link pickedOf}).
 *
 * TWO ROWS ARE ONE PERSON when one links to the other, or when both hold the
 * same address of their own AND the same name. In doubt they are two. A row
 * of value with no name that links to a named one's is on that one's line,
 * unless it names somebody else as well (`held-links.ts`).
 *
 * BY AN ADDRESS. What says who somebody is: a row of an app's people whose own
 * address it is, a row of value that names them (`holders`), a copy with no
 * link back (a booking of a guest). They are put together by name; an empty
 * one, or the address written where a name goes, is no name and makes nobody
 * of its own. With one name and no row without one, everything kept under the
 * address is that person's. With several names, or a row with none beside the
 * only one, each is known by their rows alone, and what is kept under the
 * address itself (a mail, an answer to a form, the row with no name) is a line
 * of its own: nobody can say whose it is. Whoever asks by the address alone
 * and ticks nobody still gets the only named person with all of it
 * ({@link onlyOne}), and is told how many rows had no name. Beside them:
 *
 *  - each row the address stands on for letters (`whose.ts`): the person of
 *    that row, with what is kept under the address they sign in with;
 *  - each child with no address whom one of them follows (`children.ts`).
 *
 * BY A NUMBER. Every row that holds it (`number-rows.ts`) leads to its person,
 * as above by the address or the link on it, else by the row alone: two rows
 * with one name and one number and nothing else are two people. One whose
 * number may be this one, but whose country is not known, is `maybe`. The
 * texts kept under the number are the one certain person's, or a line of
 * their own.
 *
 * The names of read-logged tables are on it: whoever is shown the list writes
 * the rows it opened to the read log first ({@link PeopleList.logged}).
 */
import { createHmac } from 'node:crypto';

import { ConflictError } from '../errors.js';
import { rowKeyOf } from '../payments/payables.js';
import { keyColumnOf, type DeclaredCopy } from '../people/declared.js';
import { normaliseAddress } from '../public-api/claim-code.js';
import type { ResolvedTable } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import type { TextErasure } from '../sms/erasure.js';
import { childrenOf, type GuardedChild } from './children.js';
import { phoneColumnsOf, phoneDigits } from './copy-rows.js';
import { partsOf } from './held-links.js';
import { heldDatabases } from './held-tables.js';
import { nameOnRow, rowsNaming, whoOnRow, type HolderPerson } from './held-who.js';
import { rowsWithNumber, type SearchedNumber } from './number-rows.js';
import { rowsByKey, sameRow, tableOf, targetOf, type RowTarget } from './reading.js';
import type { AppScope } from './scope.js';
import { findPerson, type FoundSource, type PersonFound, type PrivacyFindDeps } from './sources.js';
import { isAddress, sameName } from './values.js';
import { holderOf, rowsWith, tablesOf, type PeopleTable, type Person } from './whose.js';

type Logged = PersonFound['loggedRows'][number];

export interface PeopleListDeps extends PrivacyFindDeps {
  /** The text records kept under a number (`sms/erasure.ts`). */
  texts?: Pick<TextErasure, 'count'> | undefined;
}

/** Where a row that says who somebody is stands. */
export interface PersonPlace {
  /** The app's key, or the add-on's. */
  app: string;
  label: string;
}

/** One of the people an address or a number may mean. */
export interface PersonLine {
  /** What names them in the next request: another one once the rows behind it, or the name, have changed. */
  id: string;
  /**
   * `own`: it is theirs; `letters`: only their letters go there; `child`: one
   * of these people follows them; `address`, `number`: nobody by name, what
   * is kept under the address or the number itself.
   */
  by: 'own' | 'letters' | 'child' | 'address' | 'number';
  /** Found by a number whose country is not known: it may be another one. */
  maybe: boolean;
  name: string | null;
  places: PersonPlace[];
  /** A child's: how the one who follows them stands to them. */
  link?: GuardedChild['link'];
  /** Who it is, for the search, the download and the erasure. */
  person: Person;
  /** The rows that say who they are. */
  rows: RowTarget[];
  /** With nobody's name: how the numbers on those rows end, enough to tell whose they may be. */
  phoneEnds: string[];
}

export interface PeopleList {
  people: PersonLine[];
  /** All of one address's own lines together: that person is known by the address itself. */
  whole: Person | null;
  /** The rows of read-logged tables opened to name them. */
  logged: Logged[];
}

/** A row that says who somebody is. */
interface Identity extends PersonPlace {
  row: RowTarget;
  name: string | null;
  /** The numbers on the row. */
  phones?: string[] | undefined;
}

const NOBODY: Person = { address: '', rows: [], except: [] };

export { sameName };

/** The name a row gives somebody: the address itself, written where a name goes, is none. */
const calledOn = (name: string | null, address: string | null): string | null => (name === null || sameName(name) === '' || (address !== null && address !== '' && isAddress(name, address)) ? null : name);

/** The last digits of a number, none of a short one: a hint, never the number. */
const endOf = (phone: string): string[] => {
  const digits = phoneDigits(phone);
  return digits === null || digits.length < 7 ? [] : [digits.slice(-3)];
};

const isSet = (value: unknown): boolean => value !== null && value !== undefined && String(value).trim() !== '';
const textsOn = (row: Row, columns: readonly string[]): string[] => columns.flatMap((column) => textOn(row, column) ?? []);
const textOn = (row: Row, column: string | null | undefined): string | null => (column !== null && column !== undefined && typeof row[column] === 'string' && (row[column] as string).trim() !== '' ? (row[column] as string).trim() : null);

/** The reading of one list: what was opened for it, and each address's lines once. */
class Reading {
  readonly logged: Logged[] = [];
  readonly #lines = new Map<string, Promise<{ lines: PersonLine[]; whole: Person | null }>>();
  #tables: Promise<PeopleTable[]> | undefined;
  #held: ReturnType<typeof heldDatabases> | undefined;

  constructor(
    readonly deps: PeopleListDeps,
    readonly scope: AppScope,
  ) {}

  /** The people tables in scope, whether or not an app keeps two addresses for a person. */
  tables(): Promise<PeopleTable[]> {
    return (this.#tables ??= tablesOf(this.deps, this.scope, true));
  }

  /** The add-ons' tables in scope that say who holds a row. */
  held(): ReturnType<typeof heldDatabases> {
    return (this.#held ??= heldDatabases(this.deps, this.scope));
  }

  /** What hangs on what they hold by a declared link, on every database. */
  async parts(person: Person): Promise<RowTarget[]> {
    if (person.address === '' && person.rows.every((row) => row.as === undefined)) return [];
    const out: RowTarget[] = [];
    for (const { connectionId, tables } of await this.held()) {
      const { db } = await this.deps.manager.data(connectionId);
      out.push(...(await partsOf(db, connectionId, tables, person)));
    }
    return out.map(targetOf);
  }

  open(connectionId: string, table: ResolvedTable, row: Row): void {
    const subject = table.table.readLog?.subject;
    const key = rowKeyOf(table, row);
    if (subject === undefined || this.logged.some((one) => one.connectionId === connectionId && one.tableRef === table.id && one.rowKey === key)) return;
    this.logged.push({ connectionId, tableRef: table.id, rowKey: key, subjectKey: isSet(row[subject]) ? String(row[subject]) : null });
  }

  line(by: PersonLine['by'], name: string | null, places: readonly PersonPlace[], person: Person, rows: readonly RowTarget[], more: Pick<Partial<PersonLine>, 'link' | 'maybe' | 'phoneEnds'> = {}): PersonLine {
    const spelled = (list: readonly RowTarget[]): string[] => list.map((row) => JSON.stringify([row.connectionId, row.table, row.key, row.as ?? null])).sort();
    const id = createHmac('sha256', this.deps.secret ?? '')
      .update(JSON.stringify([by, sameName(name), person.address, person.known ?? '', person.phone?.e164 ?? '', spelled(person.rows), spelled(rows)]))
      .digest('hex')
      .slice(0, 24);
    return { id, by, maybe: false, name, places: places.filter((one, at) => places.findIndex((other) => other.app === one.app && other.label === one.label) === at), person, rows: rows.map(targetOf), phoneEnds: [], ...more };
  }

  /** The people whose own address this is, each once however often they are asked for. */
  own(address: string): Promise<{ lines: PersonLine[]; whole: Person | null }> {
    const held = this.#lines.get(address);
    if (held !== undefined) return held;
    const lines = this.#own(address);
    this.#lines.set(address, lines);
    return lines;
  }

  async #own(address: string): Promise<{ lines: PersonLine[]; whole: Person | null }> {
    const { deps } = this;
    const said: Identity[] = [];
    const letters: RowTarget[] = [];
    /** What names nobody: a company at the address, a row with no name. */
    const loose: Identity[] = [];
    const add = (one: Identity): void => {
      const name = calledOn(one.name, address);
      (name === null ? loose : said).push({ ...one, name });
    };
    for (const one of await this.tables()) {
      const own = await rowsWith(one, keyColumnOf(one.entry), address);
      for (const row of own) {
        this.open(one.connectionId, one.table, row);
        const { name, app, label, ...target } = holderOf(one, row, true);
        if (one.entry.kind === 'people') add({ row: targetOf(target), name, app, label, phones: textsOn(row, phoneColumnsOf(one.table, one.entry.phone)) });
        else loose.push({ row: targetOf(target), name: calledOn(name, address), app, label });
      }
      if (one.entry.signIn !== undefined) letters.push(...(await rowsWith(one, one.entry.email, address)).map((row): RowTarget => ({ connectionId: one.connectionId, table: one.table.id, key: rowKeyOf(one.table, row) })).filter((row) => !own.some((theirs) => rowKeyOf(one.table, theirs) === row.key)));
      for (const { table, row, name, phones } of await copiesUnder(one, address)) {
        this.open(one.connectionId, table, row);
        add({ row: { connectionId: one.connectionId, table: table.id, key: rowKeyOf(table, row) }, name, app: one.entry.appKey, label: table.table.label ?? table.name, phones });
      }
    }
    for (const one of await this.held()) {
      const { db } = await deps.manager.data(one.connectionId);
      for (const held of one.tables) {
        for (const row of await rowsNaming(db, one.connectionId, held, { address })) {
          this.open(one.connectionId, held.table, row);
          const theirs = whoOnRow(held, one.connectionId, row, { address });
          for (const holder of theirs) {
            // Entries under one mark are one person: named once, by whichever has a name.
            const same = theirs.filter((other) => other.forgotten === holder.forgotten);
            if (same.find((other) => isAddress(row[other.email], address)) !== holder) continue;
            add({ row: { connectionId: one.connectionId, table: held.table.id, key: rowKeyOf(held.table, row), as: holder.forgotten }, name: nameOf(same, row), app: held.addOn, label: held.table.table.label ?? held.table.name, phones: textsOn(row, same.flatMap((other) => other.phone ?? [])) });
          }
        }
      }
    }
    const people = new Map<string, Identity[]>();
    for (const one of said) people.set(sameName(one.name), [...(people.get(sameName(one.name)) ?? []), one]);
    const whole: Person = { address, rows: [], except: letters };
    const rowsIn = (list: readonly Identity[]): RowTarget[] => list.map((one) => one.row).filter((row, at, all) => all.findIndex((other) => sameRow(row, other)) === at);
    // What has no name and hangs on a named one's row is theirs.
    for (const group of loose.some((one) => one.row.as !== undefined) ? people.values() : []) {
      const parts = await this.parts({ ...NOBODY, known: address, rows: rowsIn(group), except: [...letters, ...rowsIn(said.filter((one) => !group.includes(one)))] });
      for (const one of loose.filter((each) => parts.some((part) => sameRow(part, each.row)))) {
        loose.splice(loose.indexOf(one), 1);
        const named = { ...one, name: group[0]!.name };
        group.push(named);
        said.push(named);
      }
    }
    // A company at the only person's address is theirs; without a person, whoever is there goes by the company's name.
    const companies = people.size > 1 ? [] : loose.filter((one) => one.name !== null);
    const open = loose.filter((one) => !companies.includes(one));
    const named = [...said, ...companies];
    if (people.size > 1 || (named.length > 0 && open.length > 0)) {
      const groups = people.size > 1 ? [...people.values()] : [named];
      const lines = groups.map((rows) => this.line('own', rows[0]!.name, rows, { ...NOBODY, known: address, rows: rowsIn(rows) }, rowsIn(rows))).sort(byName);
      const rest: Person = { address, rows: rowsIn(open), except: [...letters, ...rowsIn(named)] };
      if (await this.holds(rest)) lines.push(this.line('address', null, open, rest, rowsIn(open), hinted(open)));
      return { lines, whole };
    }
    const all = [...said, ...loose];
    if (all.length === 0 && !(await this.holds(whole))) return { lines: [], whole };
    const [only] = [...people.values()];
    // A company's address with nobody's name under it goes by the company's.
    const name = only?.[0]!.name ?? loose.find((one) => one.name !== null)?.name ?? null;
    return { lines: [this.line(only === undefined && name === null ? 'address' : 'own', name, all, whole, rowsIn(all), name === null ? hinted(all) : {})], whole };
  }

  /** Whether anything is kept of them. On the do-not-email list alone, an address is still nobody's. */
  async holds(person: Person): Promise<boolean> {
    const { sources, unsure } = await findPerson(this.deps, person, this.scope);
    return unsure.length > 0 || sources.some((source) => source.kind !== 'stop-list');
  }

  /** The person a row is about: whoever has the address on it, by the row or by its name; else whoever the row alone names. */
  async of(address: string | null, said: Identity, by: PersonLine['by']): Promise<PersonLine> {
    const identity = { ...said, name: calledOn(said.name, address) };
    const own = address === null ? [] : (await this.own(normaliseAddress(address))).lines;
    const found = own.find((line) => line.rows.some((row) => sameRow(row, identity.row))) ?? own.find((line) => (identity.name === null ? line.by === 'address' : line.by === 'own' && sameName(line.name) === sameName(identity.name)));
    if (found === undefined) return this.line(by, identity.name, [identity], { ...NOBODY, rows: [identity.row] }, [identity.row]);
    // A row with nobody's name is on nobody's line, however it was found.
    if (found.by === 'address' && identity.name === null) return found;
    // One of theirs that names no address of its own (a letters row) stands beside what the address says.
    return by === found.by ? found : { ...found, by, name: identity.name ?? found.name };
  }
}

/** The name a row of value gives one of its people, in whichever of their entries it stands. */
const nameOf = (theirs: readonly HolderPerson[], row: Row): string | null => theirs.map((holder) => nameOnRow(holder, row)).find((name) => name !== null) ?? null;

/** What a line with nobody's name is told apart by. */
const hinted = (rows: readonly Identity[]): Pick<PersonLine, 'phoneEnds'> => ({ phoneEnds: [...new Set(rows.flatMap((one) => (one.phones ?? []).flatMap(endOf)))].sort() });

const byName = (a: PersonLine, b: PersonLine): number => sameName(a.name).localeCompare(sameName(b.name)) || a.id.localeCompare(b.id);

/** The rows of a people entry's copy tables that hold the address with no link back to anybody: a guest's booking, with the name on it. */
async function copiesUnder(one: PeopleTable, address: string): Promise<{ table: ResolvedTable; row: Row; name: string | null; phones: string[] }[]> {
  const out: { table: ResolvedTable; row: Row; name: string | null; phones: string[] }[] = [];
  for (const [table, copies] of plainCopiesOf(one)) {
    for (const column of new Set(copies.filter((copy) => copy.holds === 'email' && copy.json !== true).map((copy) => copy.column))) {
      for (const row of await rowsWith({ db: one.db, table }, column, address)) {
        if (copies.some((copy) => copy.via !== null && isSet(row[copy.via])) || out.some((seen) => seen.table.id === table.id && rowKeyOf(table, seen.row) === rowKeyOf(table, row))) continue;
        out.push({ table, row, name: nameIn(copies, row), phones: textsOn(row, copies.filter((copy) => copy.holds === 'phone' && copy.json !== true).map((copy) => copy.column)) });
      }
    }
  }
  return out;
}

/** A people entry's copies on the app's own tables, by table: neither one reached through a parent, nor one on an add-on's. */
function plainCopiesOf(one: PeopleTable): [ResolvedTable, DeclaredCopy[]][] {
  const by = new Map<string, DeclaredCopy[]>();
  for (const copy of one.entry.copies) if (copy.path === undefined && copy.through === undefined) by.set(copy.table, [...(by.get(copy.table) ?? []), copy]);
  return [...by].flatMap(([id, copies]): [ResolvedTable, DeclaredCopy[]][] => {
    const table = tableOf(one.view, id);
    return table === null || table.primaryKey.length === 0 ? [] : [[table, copies]];
  });
}

const nameIn = (copies: readonly DeclaredCopy[], row: Row): string | null => copies.filter((copy) => copy.holds === 'name').map((copy) => textOn(row, copy.column)).find((name) => name !== null) ?? null;

/** Everybody an address (normalised) may mean, within the scope. */
export async function peopleAt(deps: PeopleListDeps, address: string, scope: AppScope): Promise<PeopleList> {
  const reading = new Reading(deps, scope);
  const { lines, whole } = await reading.own(address);
  const out = [...lines];
  const letters: PersonLine[] = [];
  for (const one of await reading.tables()) {
    if (one.entry.signIn === undefined) continue;
    for (const row of await rowsWith(one, one.entry.email, address)) {
      const signIn = textOn(row, one.entry.signIn);
      if (signIn !== null && isAddress(signIn, address)) continue;
      reading.open(one.connectionId, one.table, row);
      const { name, app, label, ...target } = holderOf(one, row, true);
      letters.push(await reading.of(signIn, { row: targetOf(target), name: calledOn(name, address), app, label }, 'letters'));
    }
  }
  for (const line of letters.sort(byName)) put(out, line);
  // Nobody's by name, and still kept: on the do-not-email list alone.
  if (out.length === 0 && whole !== null) {
    const { sources, unsure } = await findPerson(deps, whole, scope);
    if (sources.length + unsure.length > 0) out.push(reading.line('address', null, [], whole, []));
  }
  await withChildren(reading, out);
  return { people: out, whole: lines.length > 1 ? whole : null, logged: reading.logged };
}

/** Everybody a number may mean, within the scope. */
export async function peopleWith(deps: PeopleListDeps, number: SearchedNumber, scope: AppScope): Promise<PeopleList> {
  const reading = new Reading(deps, scope);
  const out: PersonLine[] = [];
  const add = async (certain: boolean, address: string | null, identity: Identity): Promise<void> => put(out, { ...(await reading.of(address, identity, 'own')), maybe: !certain });
  const tables = await reading.tables();
  const ofPerson = async (one: PeopleTable, row: Row, certain: boolean): Promise<void> => {
    reading.open(one.connectionId, one.table, row);
    const { name, app, label, ...target } = holderOf(one, row, true);
    await add(certain, textOn(row, keyColumnOf(one.entry)), { row: targetOf(target), name, app, label });
  };
  for (const one of tables) {
    for (const { row, certain } of await rowsWithNumber(one.db, one.table, phoneColumnsOf(one.table, one.entry.phone), number)) await ofPerson(one, row, certain);
    for (const [table, copies] of plainCopiesOf(one)) {
      const phones = copies.filter((copy) => copy.holds === 'phone' && copy.json !== true);
      for (const { row, certain } of phones.length === 0 ? [] : await rowsWithNumber(one.db, table, phones.map((copy) => copy.column), number)) {
        // A copy linked to somebody is that person's.
        const via = copies.find((copy) => copy.via !== null && isSet(row[copy.via]))?.via;
        const owner = via === undefined || via === null ? undefined : (await rowsByKey(one.db, one.table, String(row[via])))[0];
        if (owner !== undefined) await ofPerson(one, owner, certain);
        else {
          reading.open(one.connectionId, table, row);
          const address = copies.filter((copy) => copy.holds === 'email').map((copy) => textOn(row, copy.column)).find((value) => value !== null) ?? null;
          await add(certain, address, { row: { connectionId: one.connectionId, table: table.id, key: rowKeyOf(table, row) }, name: nameIn(copies, row), app: one.entry.appKey, label: table.table.label ?? table.name });
        }
      }
    }
  }
  for (const one of await reading.held()) {
    const { db } = await deps.manager.data(one.connectionId);
    for (const held of one.tables) {
      for (const holder of held.holders.people) {
        for (const { row, certain } of holder.phone === undefined ? [] : await rowsWithNumber(db, held.table, [holder.phone], number)) {
          reading.open(one.connectionId, held.table, row);
          const address = textOn(row, holder.email) ?? held.holders.people.filter((other) => other.forgotten === holder.forgotten).map((other) => textOn(row, other.email)).find((value) => value !== null) ?? null;
          await add(certain, address, { row: { connectionId: one.connectionId, table: held.table.id, key: rowKeyOf(held.table, row), as: holder.forgotten }, name: nameOf(held.holders.people.filter((other) => other.forgotten === holder.forgotten), row), app: held.addOn, label: held.table.table.label ?? held.table.name });
        }
      }
    }
  }
  await joinParts(reading, out);
  out.sort((a, b) => Number(a.maybe) - Number(b.maybe) || byName(a, b));
  if (number.e164 !== null) await withTexts(reading, out, { e164: number.e164, country: number.country });
  await withChildren(reading, out);
  return { people: out, whole: null, logged: reading.logged };
}

/** A row found by the number that hangs on what another one holds is on that one's line. */
async function joinParts(reading: Reading, out: PersonLine[]): Promise<void> {
  if (out.length < 2) return;
  for (let at = 0; at < out.length; at += 1) {
    const line = out[at]!;
    const parts = await reading.parts(line.person);
    const theirs = parts.length === 0 ? [] : out.filter((one) => one !== line && one.rows.length > 0 && one.rows.every((row) => parts.some((part) => sameRow(part, row))));
    if (theirs.length === 0) continue;
    const rows = theirs.flatMap((one) => one.rows);
    const person = line.person.address === '' ? { ...line.person, rows: [...line.person.rows, ...rows] } : line.person;
    const joined = reading.line(line.by, line.name, [...line.places, ...theirs.flatMap((one) => one.places)], person, [...line.rows, ...rows], { maybe: line.maybe && theirs.every((one) => one.maybe) });
    out[at] = joined;
    for (const one of theirs) out.splice(out.indexOf(one), 1);
    at = out.indexOf(joined);
  }
}

/**
 * What is kept under the number itself, the rows that hold it with nobody's
 * name and no address among it: the one certain person's, or a line of its
 * own. Nobody on the list is given what stands on another one's rows.
 */
async function withTexts(reading: Reading, out: PersonLine[], phone: NonNullable<Person['phone']>): Promise<void> {
  const nameless = out.filter((one) => !one.maybe && one.by === 'own' && one.name === null && one.person.address === '' && one.person.known === undefined);
  const certain = out.filter((one) => !one.maybe && !nameless.includes(one));
  if (certain.length === 1 && nameless.length === 0) {
    const [only] = certain;
    out[out.indexOf(only!)] = reading.line(only!.by, only!.name, only!.places, { ...only!.person, phone }, only!.rows);
    return;
  }
  for (const one of nameless) out.splice(out.indexOf(one), 1);
  const loose = nameless.flatMap((one) => one.rows);
  const places = nameless.flatMap((one) => one.places);
  const rows = [...loose, ...out.flatMap((one) => one.rows)];
  for (const one of out) one.person = { ...one.person, except: [...one.person.except, ...rows.filter((row) => !one.rows.some((own) => sameRow(own, row)))] };
  const texts: Person = { ...NOBODY, phone, rows: loose, except: out.flatMap((one) => one.rows) };
  if (loose.length > 0) {
    out.push(reading.line('number', null, places, texts, loose));
    return;
  }
  const records = reading.deps.texts === undefined || reading.scope !== null ? null : await reading.deps.texts.count({ phone: phone.e164, country: phone.country, person: null, everywhere: true });
  if ((records !== null && Object.values(records).some((count) => count > 0)) || (await reading.holds(texts))) out.push(reading.line('number', null, [], texts, []));
}

/** The children with no address whom one of these people follows, or followed. */
async function withChildren(reading: Reading, out: PersonLine[]): Promise<void> {
  for (const one of [...out]) {
    // Whoever gave no name may follow somebody all the same; what is kept under an address alone follows nobody.
    if (one.rows.length === 0) continue;
    for (const { name, app, label, link, ...target } of await childrenOf(reading.deps, one.person, reading.scope)) {
      const row = targetOf(target);
      put(out, reading.line('child', name, [{ app, label }], { ...NOBODY, rows: [row] }, [row], { link }));
    }
  }
}

/** One person once: found by two rows, or as a member and as a child. */
function put(out: PersonLine[], line: PersonLine): void {
  const same = out.find((one) => one.id === line.id || (line.rows.length > 0 && one.rows.length > 0 && line.rows.some((row) => one.rows.some((other) => sameRow(row, other)))));
  if (same === undefined) out.push(line);
  // Certain by one row is certain.
  else if (same.maybe && !line.maybe) same.maybe = false;
}

/** Where a member of staff ticks who is meant. */
const PERSON_PAGE = '/studio/privacy?tab=person';

/**
 * Several are meant and nobody was ticked. An app that sends an address alone
 * shows this sentence as it is, so it says what a person can do about it.
 */
const choosePeople = (people: number, by: 'address' | 'number'): ConflictError =>
  new ConflictError(
    `${people > 1 ? `Several people share this ${by}` : `This ${by} may be somebody else's`}, so nothing was done. Choose who is meant in Adminium: Studio, Privacy & public pages, A person's data (${PERSON_PAGE}).`,
    'CONFLICT',
    { reason: 'choose-people', people, page: PERSON_PAGE },
  );

/** Who was meant, as the erasure takes them. */
export interface Picked {
  name: string | null;
  person: Person;
  /** The rows that say who they are. */
  rows?: readonly RowTarget[] | undefined;
  /** One who may be followed by somebody (`child-links.ts`): those links end with them. */
  child?: RowTarget | undefined;
  /** Nobody was ticked, and the only named person took the rows with no name along: how many. */
  nameless?: number | undefined;
}

/**
 * Who is meant when an address alone was sent, as apps from before the list
 * send it: the only one there is; or the only one with a name, with all that
 * is kept under the address. Null when there is nobody, or it is not certain.
 */
export function onlyOne(list: PeopleList): Picked | null {
  const own = list.people.filter((one) => one.by !== 'child');
  const [first] = own;
  if (first === undefined || own.some((one) => one.maybe)) return null;
  if (own.length === 1) return asPicked(first);
  const named = own.filter((one) => one.by === 'own');
  if (list.whole === null || named.length !== 1 || own.length !== 2) return null;
  const open = own.find((one) => one.by === 'address');
  return open === undefined ? null : { name: named[0]!.name, person: list.whole, rows: own.flatMap((one) => one.rows), nameless: open.rows.length };
}

/**
 * The ticked people, by their ids. Without ticks, {@link onlyOne}; children
 * are not counted: they are nobody's address. All the people of one address together are that address's person, whole.
 */
export function pickedOf(list: PeopleList, ids: readonly string[] | undefined, nobody: Person): Picked[] {
  const own = list.people.filter((one) => one.by !== 'child');
  if (ids === undefined || ids.length === 0) {
    if (own.length === 0) return [{ name: null, person: nobody }];
    const only = onlyOne(list);
    if (only === null) throw choosePeople(own.length, nobody.address === '' ? 'number' : 'address');
    return [only];
  }
  const ticked = [...new Set(ids)].map((id) => list.people.find((one) => one.id === id));
  if (ticked.includes(undefined)) throw new ConflictError('What is known of these people has changed. Search again.', 'CONFLICT', { reason: 'people-changed' });
  const lines = ticked as PersonLine[];
  const address = list.people.filter((one) => one.by === 'own' || one.by === 'address');
  if (list.whole === null || address.length < 2 || !address.every((one) => lines.includes(one))) return lines.map(asPicked);
  return [{ name: null, person: list.whole, rows: address.flatMap((one) => one.rows) }, ...lines.filter((one) => !address.includes(one)).map(asPicked)];
}

const asPicked = (line: PersonLine): Picked => ({ name: line.name, person: line.person, rows: line.rows, ...((line.by === 'child' || line.by === 'letters') && line.rows[0] !== undefined ? { child: line.rows[0] } : {}) });

/** The names of who was meant, all of one address's people too when they were taken together. */
export function namesOf(list: PeopleList, picked: readonly Picked[]): string[] {
  const names = picked.flatMap((one) => (one.person === list.whole ? list.people.filter((line) => line.by === 'own').map((line) => line.name) : [one.name]));
  return [...new Set(names.filter((name): name is string => name !== null))];
}

/** What hangs on somebody, by kind and place: what the list shows beside their name. */
export async function hangsOn(deps: PeopleListDeps, person: Person, scope: AppScope): Promise<Pick<FoundSource, 'kind' | 'app' | 'label' | 'held' | 'count' | 'unsure' | 'names'>[]> {
  const { sources, unsure } = await findPerson(deps, person, scope);
  return [...sources, ...unsure].map(({ kind, app, label, held, count, unsure: isUnsure, names }) => ({ kind, app, label, ...(held === undefined ? {} : { held }), count, ...(isUnsure === undefined ? {} : { unsure: isUnsure }), ...(names === undefined ? {} : { names }) }));
}

